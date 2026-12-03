(function () {
    const READY_EVENT = "euraboard:bluemap.ready";
    const PONG_EVENT = "euraboard:bluemap.pong";
    const MAP_EVENT = "euraboard:bluemap.map.changed";
    const VIEW_EVENT = "euraboard:bluemap.view.changed";
    const INTERACTION_EVENT = "euraboard:map-interaction";
    const DEFAULT_CONFIG_URL = "addons/euraboard/euraboard.config.json";
    const HOST_COMMAND_EVENT = "euraboard:bluemap.command";
    const PROPERTY_LAYER_ID = "euraboard-properties";
    const LABEL_LAYER_ID = "euraboard-property-labels";
    const TERRITORY_LAYER_ID = "euragangs-territories";
    const TERRITORY_LABEL_LAYER_ID = "euraboard-territory-labels";
    const BEACON_SUFFIX = "__beacon";
    const PERSISTENT_LAYER_IDS = [PROPERTY_LAYER_ID, LABEL_LAYER_ID, TERRITORY_LABEL_LAYER_ID];

    let entityResolver = null;
    let loadedConfig = null;
    let propertiesByMap = new Map();
    let propertyIndex = new Map();
    let bluemapApp = null;
    let propertyLayer = null;
    let labelLayer = null;
    let territoryLabelLayer = null;
    let guardedMarkerRoot = null;
    let expectedParentOrigin = null;

    let territoryMetadataMap = new Map();
    let territoryMetadataLowerMap = new Map();
    let selectedTerritoryMarkerId = null;
    let hoveredTerritoryMarkerId = null;
    let visibleTerritoryMarkerIds = null;
    let territoryBeaconsDesiredVisible = null;
    let lastBeaconClick = { markerId: null, at: 0 };
    let currentZoomTier = "medium";
    let collisionTimer = null;
    let collisionRaf = null;

    try {
        expectedParentOrigin = document.referrer ? new URL(document.referrer).origin : null;
    } catch {
        expectedParentOrigin = null;
    }

    function emit(name, detail) {
        window.dispatchEvent(new CustomEvent(name, { detail }));
        if (window.parent && window.parent !== window) {
            window.parent.postMessage({
                type: name,
                detail,
            }, expectedParentOrigin || "*");
        }
    }

    function isTrustedParentMessage(event) {
        if (!window.parent || event.source !== window.parent) return false;
        return !expectedParentOrigin || event.origin === expectedParentOrigin;
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function parseHexColor(hex, alpha) {
        const clean = typeof hex === "string" ? hex.trim().replace(/^#/, "") : "";
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
            return { r: 148, g: 163, b: 184, a: alpha };
        }
        const bigint = parseInt(clean, 16);
        return {
            r: (bigint >> 16) & 255,
            g: (bigint >> 8) & 255,
            b: bigint & 255,
            a: alpha,
        };
    }

    function formatFallbackTerritoryName(markerId, fallbackLabel) {
        if (fallbackLabel && typeof fallbackLabel === "string" && fallbackLabel.trim()) {
            return fallbackLabel
                .trim()
                .replace(/^(zone\s+)?strat[eé]gique\s*[·:–-]\s*/i, "")
                .replace(/^zone[_\s-]+/i, "")
                .replace(/[_-]+/g, " ");
        }
        const tail = String(markerId || "").split(":").pop() || String(markerId || "");
        return tail
            .replace(/^zone[_\s-]+/i, "")
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, c => c.toUpperCase());
    }

    function normalizeTerritoryMarkerId(rawId) {
        if (!rawId || typeof rawId !== "string") return null;
        return rawId.endsWith(BEACON_SUFFIX) ? rawId.slice(0, -BEACON_SUFFIX.length) : rawId;
    }

    async function loadJson(url) {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error("Failed to load " + url);
        return await response.json();
    }

    async function ensureConfig() {
        if (loadedConfig) return loadedConfig;
        loadedConfig = await loadJson(DEFAULT_CONFIG_URL);
        await loadProperties(loadedConfig.propertiesUrl || "addons/euraboard/properties.json");
        return loadedConfig;
    }

    async function loadProperties(url) {
        const data = await loadJson(url);
        const properties = Array.isArray(data) ? data : (Array.isArray(data.properties) ? data.properties : []);
        propertiesByMap = new Map();
        propertyIndex = new Map();

        for (const property of properties) {
            const mapId = property.mapId || "world";
            if (!propertiesByMap.has(mapId)) propertiesByMap.set(mapId, []);
            propertiesByMap.get(mapId).push(property);

            const ids = [property.id, property.markerId, property.labelMarkerId];
            for (const id of ids) {
                if (id) propertyIndex.set(id, property);
            }
        }
    }

    function markerFromInteraction(detail) {
        const intersections = detail?.intersections || [];
        for (const entry of intersections) {
            const found = markerFromObject(entry.object);
            if (found.markerId) return found;
        }

        if (detail?.object) {
            return markerFromObject(detail.object);
        }

        return {
            markerId: null,
            markerType: null,
            markerLabel: null,
        };
    }

    function markerFromObject(object) {
        while (object) {
            if (object.data?.id) {
                return {
                    markerId: object.data.id,
                    markerType: object.data.type || null,
                    markerLabel: object.data.label || null,
                };
            }
            object = object.parent;
        }
        return {
            markerId: null,
            markerType: null,
            markerLabel: null,
        };
    }

    function mapPosition(detail) {
        const hit = detail?.hit || detail?.hiresHit || detail?.lowresHits?.[0] || detail?.intersections?.[0] || null;
        let point = hit?.pointOnLine || hit?.point || null;
        if (!point && detail?.ray?.origin && detail?.ray?.direction && Math.abs(detail.ray.direction.y) > 1e-5) {
            const t = (64 - detail.ray.origin.y) / detail.ray.direction.y;
            if (t > 0) {
                point = {
                    x: detail.ray.origin.x + detail.ray.direction.x * t,
                    y: 64,
                    z: detail.ray.origin.z + detail.ray.direction.z * t,
                };
            }
        }
        if (!point && detail?.object?.position) {
            return {
                x: detail.object.position.x,
                y: detail.object.position.y,
                z: detail.object.position.z,
            };
        }
        if (!point) return null;
        return {
            x: point.x,
            y: point.y,
            z: point.z,
        };
    }

    function getPropertyForMarker(markerId) {
        return propertyIndex.get(markerId) || null;
    }

    function installPersistentLayerGuard() {
        const root = bluemapApp?.mapViewer?.markers;
        if (!root || guardedMarkerRoot === root) return root;

        const originalUpdate = root.updateMarkerSetsFromData.bind(root);
        root.updateMarkerSetsFromData = (data, ignored = []) => {
            const keep = Array.from(new Set([...ignored, ...PERSISTENT_LAYER_IDS]));
            const result = originalUpdate(data, keep);
            window.setTimeout(() => syncTerritoryOverlay(), 0);
            return result;
        };
        guardedMarkerRoot = root;
        propertyLayer = null;
        labelLayer = null;
        territoryLabelLayer = null;
        return root;
    }

    function ensureLayers() {
        const BlueMap = window.BlueMap;
        const root = installPersistentLayerGuard();
        if (!root) return false;

        if (!propertyLayer || root.markerSets.get(PROPERTY_LAYER_ID) !== propertyLayer) {
            propertyLayer = new BlueMap.MarkerSet(PROPERTY_LAYER_ID, {
                label: "Régions immobilières",
                toggleable: true,
                defaultHidden: true,
            });
            root.add(propertyLayer);
        }
        if (!labelLayer || root.markerSets.get(LABEL_LAYER_ID) !== labelLayer) {
            labelLayer = new BlueMap.MarkerSet(LABEL_LAYER_ID, {
                label: "Libellés immobiliers",
                toggleable: true,
                defaultHidden: true,
            });
            root.add(labelLayer);
        }
        if (!territoryLabelLayer || root.markerSets.get(TERRITORY_LABEL_LAYER_ID) !== territoryLabelLayer) {
            territoryLabelLayer = new BlueMap.MarkerSet(TERRITORY_LABEL_LAYER_ID, {
                label: "Balises territoires",
                toggleable: true,
                defaultHidden: true,
            });
            if (territoryBeaconsDesiredVisible !== null) {
                territoryLabelLayer.visible = Boolean(territoryBeaconsDesiredVisible);
            }
            root.add(territoryLabelLayer);
        }
        return true;
    }

    function findMarkerSet(root, layerId) {
        if (!root) return null;
        if (root.data?.id === layerId) return root;
        for (const child of root.markerSets?.values?.() || []) {
            const match = findMarkerSet(child, layerId);
            if (match) return match;
        }
        return null;
    }

    function resolveTerritoryMetadata(markerId, fallbackLabel) {
        const normalized = normalizeTerritoryMarkerId(markerId) || markerId;
        const meta =
            territoryMetadataMap.get(normalized) ||
            territoryMetadataLowerMap.get(String(normalized || "").toLowerCase()) ||
            null;
        return {
            markerId: normalized,
            displayName: meta?.displayName || formatFallbackTerritoryName(normalized, fallbackLabel),
            gangName: meta?.gangName || null,
            gangColor: meta?.gangColor || null,
            status: meta?.status || "unknown",
            hasMetadata: Boolean(meta),
        };
    }

    function computeZoomTier() {
        const dist = bluemapApp?.mapViewer?.controlsManager?.distance;
        if (typeof dist !== "number" || !Number.isFinite(dist)) return currentZoomTier;
        // Hysteresis (+/- 22) prevents rapid flickering when hovering near tier boundaries
        if (currentZoomTier === "global") {
            if (dist < 758) currentZoomTier = dist <= 280 ? "close" : "medium";
        } else if (currentZoomTier === "close") {
            if (dist > 302) currentZoomTier = dist >= 780 ? "global" : "medium";
        } else {
            if (dist >= 802) currentZoomTier = "global";
            else if (dist <= 258) currentZoomTier = "close";
        }
        return currentZoomTier;
    }

    function applyZoomTierAttribute() {
        const tier = computeZoomTier();
        if (document.documentElement.dataset.ebZoomTier !== tier) {
            document.documentElement.dataset.ebZoomTier = tier;
        }
        return tier;
    }

    function beaconPriority(markerId) {
        if (isMarkerSelected(markerId)) return 1000;
        if (isMarkerHovered(markerId)) return 900;
        const meta = resolveTerritoryMetadata(markerId, null);
        if (meta.status === "contested") return 800;
        if (Array.isArray(visibleTerritoryMarkerIds)) return 700;
        if (meta.status === "controlled" && meta.gangName) return 400;
        if (meta.status === "neutral") return 250;
        return 150;
    }

    function runBeaconCollisionPass() {
        applyZoomTierAttribute();
        const nodes = Array.from(document.querySelectorAll(".euraboard-territory-beacon"));
        if (!nodes.length) return;

        // First clear collided class so measurements reflect true natural pill dimensions
        for (const el of nodes) {
            el.classList.remove("is-collided");
        }

        const items = nodes
            .map((el) => {
                const markerId = el.getAttribute("data-territory-marker-id") || "";
                const rect = el.getBoundingClientRect();
                return {
                    el,
                    markerId,
                    priority: beaconPriority(markerId),
                    rect,
                };
            })
            .filter((item) => item.rect.width > 0 && item.rect.height > 0)
            .sort((a, b) => b.priority - a.priority || a.markerId.localeCompare(b.markerId));

        const pad = currentZoomTier === "global" ? 4 : 6;
        const placed = [];

        for (const item of items) {
            const { rect } = item;
            const isPinned = item.priority >= 800; // Selected, hovered, or active war ALWAYS visible
            let overlaps = false;
            if (!isPinned) {
                for (const p of placed) {
                    if (
                        rect.left - pad < p.right + pad &&
                        rect.right + pad > p.left - pad &&
                        rect.top - pad < p.bottom + pad &&
                        rect.bottom + pad > p.top - pad
                    ) {
                        overlaps = true;
                        break;
                    }
                }
            }
            if (overlaps) {
                item.el.classList.add("is-collided");
            } else {
                placed.push(rect);
            }
        }
    }

    function scheduleCollisionPass(delayMs = 110) {
        if (collisionTimer) return;
        collisionTimer = window.setTimeout(() => {
            collisionTimer = null;
            if (collisionRaf) window.cancelAnimationFrame(collisionRaf);
            collisionRaf = window.requestAnimationFrame(() => {
                collisionRaf = null;
                runBeaconCollisionPass();
            });
        }, delayMs);
    }

    function isMarkerSelected(markerId) {
        if (!selectedTerritoryMarkerId || !markerId) return false;
        return selectedTerritoryMarkerId.toLowerCase() === markerId.toLowerCase();
    }

    function isMarkerHovered(markerId) {
        if (!hoveredTerritoryMarkerId || !markerId) return false;
        return hoveredTerritoryMarkerId.toLowerCase() === markerId.toLowerCase();
    }

    function styleTerritoryShape(markerId, shapeMarker) {
        if (!shapeMarker) return;
        const meta = resolveTerritoryMetadata(markerId, shapeMarker.data?.label);
        const selected = isMarkerSelected(markerId);
        const hovered = isMarkerHovered(markerId);

        let fillHex = "#94a3b8";
        let borderHex = "#cbd5e1";
        let fillAlpha = selected ? 0.36 : hovered ? 0.28 : 0.18;
        let borderAlpha = selected ? 1.0 : hovered ? 0.95 : 0.78;
        let lineWidth = selected ? 5 : hovered ? 4 : 2.5;

        if (meta.status === "contested") {
            fillHex = "#f43f5e";
            borderHex = "#fb7185";
            fillAlpha = selected ? 0.44 : hovered ? 0.36 : 0.28;
            borderAlpha = 1.0;
            lineWidth = selected ? 5.5 : hovered ? 4.5 : 3.2;
        } else if (meta.status === "controlled" && meta.gangColor) {
            fillHex = meta.gangColor;
            borderHex = selected ? "#ffffff" : meta.gangColor;
            fillAlpha = selected ? 0.42 : hovered ? 0.34 : 0.24;
            borderAlpha = selected ? 1.0 : hovered ? 0.96 : 0.9;
            lineWidth = selected ? 5 : hovered ? 4 : 2.8;
        } else if (meta.status === "unknown") {
            fillHex = "#64748b";
            borderHex = selected ? "#38bdf8" : "#94a3b8";
            fillAlpha = selected ? 0.30 : hovered ? 0.22 : 0.12;
            borderAlpha = selected ? 0.95 : hovered ? 0.78 : 0.55;
            lineWidth = selected ? 4.5 : hovered ? 3.5 : 2.0;
        }

        const fillRgba = parseHexColor(fillHex, fillAlpha);
        const borderRgba = parseHexColor(borderHex, borderAlpha);

        if (shapeMarker.fill?.color?.setRGB) {
            shapeMarker.fill.color.setRGB(fillRgba.r / 255, fillRgba.g / 255, fillRgba.b / 255);
            shapeMarker.fill.opacity = fillRgba.a;
        }
        if (shapeMarker.border?.color?.setRGB) {
            shapeMarker.border.color.setRGB(borderRgba.r / 255, borderRgba.g / 255, borderRgba.b / 255);
            shapeMarker.border.opacity = borderRgba.a;
            shapeMarker.border.linewidth = lineWidth;
        }

        // Prevent native BlueMap popup from obstructing EuraBoard's SelectedTerritoryCard
        shapeMarker.onClick = () => false;
    }

    function createTerritoryBeaconHtml(markerId, meta, selected) {
        const isFilterMatch = Array.isArray(visibleTerritoryMarkerIds);
        const statusClass =
            meta.status === "contested"
                ? "is-contested"
                : meta.status === "controlled" && meta.gangName
                    ? "is-controlled"
                    : meta.status === "neutral"
                        ? "is-neutral"
                        : "is-unknown";
        const selectedClass = selected ? " is-selected" : "";
        const priorityClass =
            selected || meta.status === "contested" || isFilterMatch ? " is-priority" : "";
        const dotColor =
            meta.status === "contested"
                ? "#f43f5e"
                : meta.status === "controlled" && meta.gangColor
                    ? meta.gangColor
                    : meta.status === "neutral"
                        ? "#94a3b8"
                        : "#64748b";
        const warTag = meta.status === "contested"
            ? `<span class="euraboard-territory-war" aria-label="En guerre">⚔</span>`
            : "";
        const ownerSub = meta.gangName
            ? `<span class="euraboard-territory-gang">${escapeHtml(meta.gangName)}</span>`
            : meta.status === "unknown"
                ? `<span class="euraboard-territory-gang">Statut indisponible</span>`
                : "";
        const titleSuffix = meta.gangName
            ? " · " + meta.gangName
            : meta.status === "neutral"
                ? " · Neutre"
                : meta.status === "unknown"
                    ? " · Statut indisponible"
                    : "";

        return `
            <button
                type="button"
                class="euraboard-territory-beacon ${statusClass}${selectedClass}${priorityClass}"
                data-territory-marker-id="${escapeHtml(markerId)}"
                data-territory-status="${escapeHtml(meta.status)}"
                style="--territory-accent:${escapeHtml(dotColor)};"
                title="${escapeHtml(meta.displayName + titleSuffix)}"
            >
                <span class="euraboard-territory-dot" style="background:${escapeHtml(dotColor)};"></span>
                <span class="euraboard-territory-text">
                    <span class="euraboard-territory-name">${escapeHtml(meta.displayName)}</span>
                    ${ownerSub}
                </span>
                ${warTag}
            </button>
        `;
    }

    function emitTerritorySelection(markerId, position, label) {
        const normalized = normalizeTerritoryMarkerId(markerId);
        if (!normalized) return;

        selectedTerritoryMarkerId = normalized;
        syncTerritoryOverlay();

        const meta = resolveTerritoryMetadata(normalized, label);
        emit(INTERACTION_EVENT, {
            source: "bluemap",
            action: "click",
            mapId: window.BlueMapEmbed?.getState?.().mapId || bluemapApp?.mapViewer?.map?.data?.id || null,
            markerId: normalized,
            markerType: "territory",
            markerLabel: meta.displayName,
            position: position || null,
            entityType: "territory",
            entityId: normalized,
            payload: {
                markerId: normalized,
                label: meta.displayName,
                gangName: meta.gangName,
                status: meta.status,
            },
        });
    }

    function syncTerritoryOverlay() {
        if (!bluemapApp || !ensureLayers()) return false;
        const territorySet = findMarkerSet(bluemapApp.mapViewer?.markers, TERRITORY_LAYER_ID);
        if (!territorySet || !territorySet.markers || territorySet.markers.size === 0) return false;

        const BlueMap = window.BlueMap;
        const allowedLower = Array.isArray(visibleTerritoryMarkerIds)
            ? new Set(visibleTerritoryMarkerIds.map(id => String(id).toLowerCase()))
            : null;

        const activeBeaconIds = new Set();

        territorySet.markers.forEach((shapeMarker, markerId) => {
            const isVisible = allowedLower ? allowedLower.has(String(markerId).toLowerCase()) : true;
            shapeMarker.visible = isVisible;
            styleTerritoryShape(markerId, shapeMarker);

            const pos = shapeMarker.position || shapeMarker._markerData?.position;
            if (!pos) return;

            const beaconId = markerId + BEACON_SUFFIX;
            activeBeaconIds.add(beaconId);

            const meta = resolveTerritoryMetadata(markerId, shapeMarker.data?.label);
            const selected = isMarkerSelected(markerId);
            const html = createTerritoryBeaconHtml(markerId, meta, selected);

            let beacon = territoryLabelLayer.markers?.get?.(beaconId);
            if (!beacon) {
                beacon = new BlueMap.HtmlMarker(beaconId);
                territoryLabelLayer.add(beacon);
            }

            beacon.updateFromData({
                position: { x: pos.x, y: (pos.y ?? 64) + 3, z: pos.z },
                label: meta.displayName,
                listed: false,
                sorting: selected ? 100 : meta.status === "contested" ? 50 : 10,
                html,
                classes: ["euraboard-territory-marker", selected ? "euraboard-territory-marker-selected" : ""].filter(Boolean),
                minDistance: 0,
                maxDistance: 4000,
            });
            beacon.visible = isVisible;

            const el = beacon.element;
            if (el) {
                el.dataset.territoryMarkerId = markerId;
                if (!el.dataset.ebBound) {
                    el.dataset.ebBound = "1";
                    el.addEventListener("click", (evt) => {
                        evt.stopPropagation();
                        const targetId = el.dataset.territoryMarkerId;
                        if (!targetId) return;
                        lastBeaconClick = { markerId: targetId, at: Date.now() };
                        emitTerritorySelection(targetId, { x: pos.x, y: pos.y, z: pos.z }, meta.displayName);
                    });
                    el.addEventListener("mouseenter", () => {
                        const targetId = el.dataset.territoryMarkerId;
                        if (!targetId || hoveredTerritoryMarkerId === targetId) return;
                        hoveredTerritoryMarkerId = targetId;
                        styleTerritoryShape(targetId, shapeMarker);
                        bluemapApp?.mapViewer?.updateFrame?.();
                    });
                    el.addEventListener("mouseleave", () => {
                        if (!hoveredTerritoryMarkerId) return;
                        hoveredTerritoryMarkerId = null;
                        styleTerritoryShape(markerId, shapeMarker);
                        bluemapApp?.mapViewer?.updateFrame?.();
                    });
                }
            }
        });

        // Remove stale beacons if any territory disappeared
        if (territoryLabelLayer.markers) {
            for (const existingId of Array.from(territoryLabelLayer.markers.keys())) {
                if (!activeBeaconIds.has(existingId)) {
                    territoryLabelLayer.remove(existingId);
                }
            }
        }

        bluemapApp?.mapViewer?.updateFrame?.();
        scheduleCollisionPass(60);
        return true;
    }

    function setTransientLayerVisibility(layerId, visible) {
        // Les écrans EuraBoard ont des couches différentes. Leur visibilité ne
        // doit jamais contaminer un autre écran via le localStorage BlueMap.
        try {
            localStorage.removeItem("bluemap-markerset-" + encodeURIComponent(layerId) + "-visible");
        } catch {
            // Le stockage peut être bloqué par le navigateur ; la vue reste pilotable.
        }
        if (layerId === TERRITORY_LABEL_LAYER_ID) {
            territoryBeaconsDesiredVisible = Boolean(visible);
        }
        const markerSet = findMarkerSet(bluemapApp?.mapViewer?.markers, layerId);
        if (!markerSet) return false;
        markerSet.visible = Boolean(visible);
        bluemapApp?.mapViewer?.updateFrame?.();
        scheduleCollisionPass(60);
        return true;
    }

    function setVisibleMarkers(layerId, markerIds) {
        if (layerId === TERRITORY_LAYER_ID) {
            visibleTerritoryMarkerIds = Array.isArray(markerIds) ? markerIds : null;
            return syncTerritoryOverlay();
        }
        const markerSet = findMarkerSet(bluemapApp?.mapViewer?.markers, layerId);
        if (!markerSet) return false;
        const allowed = new Set(Array.isArray(markerIds) ? markerIds : []);
        markerSet.markers?.forEach((marker, markerId) => {
            marker.visible = allowed.has(markerId);
        });
        bluemapApp?.mapViewer?.updateFrame?.();
        scheduleCollisionPass(60);
        return true;
    }

    function focusMarkerSmart(markerId) {
        if (!markerId) return false;
        const normalized = normalizeTerritoryMarkerId(markerId) || markerId;
        const isTerritory = normalized.toLowerCase().startsWith("euragangs-zone:");

        if (isTerritory) {
            selectedTerritoryMarkerId = normalized;
            syncTerritoryOverlay();

            const territorySet = findMarkerSet(bluemapApp?.mapViewer?.markers, TERRITORY_LAYER_ID);
            if (territorySet?.markers) {
                let actualKey = normalized;
                if (!territorySet.markers.has(actualKey)) {
                    const lower = normalized.toLowerCase();
                    for (const key of territorySet.markers.keys()) {
                        if (key.toLowerCase() === lower) {
                            actualKey = key;
                            break;
                        }
                    }
                }
                const focused = window.BlueMapEmbed?.focusMarker?.(actualKey);
                if (focused) return true;
                const marker = territorySet.markers.get(actualKey);
                if (marker?.position) {
                    window.BlueMapEmbed?.flyTo?.(marker.position, { distance: 170 });
                    return true;
                }
            }
        }

        return Boolean(window.BlueMapEmbed?.focusMarker?.(normalized));
    }

    function createMarkerHtml(property) {
        const price = property.price ? `<span class="euraboard-property-price">${property.price}</span>` : "";
        return `
            <div class="euraboard-property-chip">
                <span class="euraboard-property-label">${property.label || property.id}</span>
                ${price}
            </div>
        `;
    }

    function propertyColor(property, alpha) {
        return parseHexColor(property.color || "#246fff", alpha);
    }

    function buildGeometryMarker(property) {
        const BlueMap = window.BlueMap;
        const geometry = property.geometry || {};
        const markerId = property.markerId || property.id;
        const kind = geometry.kind || "html";

        if (kind === "shape") {
            const marker = new BlueMap.ShapeMarker(markerId);
            marker.onClick = () => false;
            marker.updateFromData({
                position: geometry.position || property.position || { x: 0, y: 0, z: 0 },
                label: property.label || property.id,
                listed: true,
                shape: geometry.shape || [],
                shapeY: geometry.shapeY ?? geometry.height ?? property.position?.y ?? 0,
                holes: geometry.holes || [],
                fillColor: propertyColor(property, 0.18),
                lineColor: propertyColor(property, 1),
                lineWidth: geometry.lineWidth ?? 3,
                depthTest: false,
                minDistance: geometry.minDistance ?? 0,
                maxDistance: geometry.maxDistance,
            });
            return marker;
        }

        if (kind === "extrude") {
            const marker = new BlueMap.ExtrudeMarker(markerId);
            marker.onClick = () => false;
            marker.updateFromData({
                position: geometry.position || property.position || { x: 0, y: 0, z: 0 },
                label: property.label || property.id,
                listed: true,
                shape: geometry.shape || [],
                holes: geometry.holes || [],
                shapeMinY: geometry.shapeMinY ?? 0,
                shapeMaxY: geometry.shapeMaxY ?? 1,
                fillColor: propertyColor(property, 0.14),
                lineColor: propertyColor(property, 1),
                lineWidth: geometry.lineWidth ?? 2,
                depthTest: false,
                minDistance: geometry.minDistance ?? 0,
                maxDistance: geometry.maxDistance,
            });
            return marker;
        }

        const marker = new BlueMap.HtmlMarker(markerId);
        marker.updateFromData({
            position: property.position || { x: 0, y: 64, z: 0 },
            label: property.label || property.id,
            listed: true,
            sorting: property.sorting || 0,
            html: createMarkerHtml(property),
            classes: ["euraboard-property"],
            minDistance: property.minDistance || 0,
            maxDistance: property.maxDistance,
        });
        return marker;
    }

    function buildLabelMarker(property) {
        const BlueMap = window.BlueMap;
        const labelAnchor = property.labelAnchor || property.position;
        if (!labelAnchor) return null;

        const marker = new BlueMap.HtmlMarker(property.labelMarkerId || `${property.id}__label`);
        marker.updateFromData({
            position: labelAnchor,
            label: property.label || property.id,
            listed: false,
            sorting: (property.sorting || 0) + 1,
            html: createMarkerHtml(property),
            classes: ["euraboard-property", "euraboard-property-label-only"],
            minDistance: property.labelMinDistance || 0,
            maxDistance: property.labelMaxDistance,
        });
        return marker;
    }

    function renderPropertiesForCurrentMap() {
        if (!bluemapApp) return;

        const mapId = window.BlueMapEmbed?.getState?.().mapId || bluemapApp.mapViewer.map?.data?.id;
        const properties = propertiesByMap.get(mapId) || [];
        if (!ensureLayers()) return;
        propertyLayer.clear();
        labelLayer.clear();

        for (const property of properties) {
            const geometryMarker = buildGeometryMarker(property);
            propertyLayer.add(geometryMarker);

            if (property.geometry && property.position) {
                const labelMarker = buildLabelMarker(property);
                if (labelMarker) labelLayer.add(labelMarker);
            }
        }

        syncTerritoryOverlay();
    }

    function onReady(event) {
        bluemapApp = event.detail.app;
        if (bluemapApp?.events && !bluemapApp.events.__ebInteractionBound) {
            bluemapApp.events.__ebInteractionBound = true;
            bluemapApp.events.addEventListener("bluemapMapInteraction", onMapInteraction);
            bluemapApp.events.addEventListener("bluemapCameraMoved", () => scheduleCollisionPass(110));
        }
        applyZoomTierAttribute();
        ensureConfig()
            .then(() => {
                renderPropertiesForCurrentMap();
                window.setTimeout(syncTerritoryOverlay, 350);
                window.setTimeout(syncTerritoryOverlay, 1200);
                emit(READY_EVENT, {
                    source: "bluemap",
                    bridgeVersion: 7,
                    mapId: event.detail.map?.id || null,
                    apiVersion: event.detail.api?.version || null,
                });
            })
            .catch(error => console.error("[EuraBoardBlueMapBridge]", error));
    }

    function onMapChanged(event) {
        renderPropertiesForCurrentMap();
        window.setTimeout(() => {
            renderPropertiesForCurrentMap();
            syncTerritoryOverlay();
        }, 200);
        emit(MAP_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
        });
    }

    function onViewChanged(event) {
        // La vue change de caméra mais pas de carte : conserver les MarkerSet
        // évite de recréer des centaines de marqueurs pendant l'animation 2D.
        ensureLayers();
        scheduleCollisionPass(140);
        emit(VIEW_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
            view: event.detail.view || null,
        });
    }

    function pointInPolygon(x, z, polygon) {
        if (!Array.isArray(polygon) || polygon.length < 3) return false;
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = Number(polygon[i]?.x);
            const zi = Number(polygon[i]?.z);
            const xj = Number(polygon[j]?.x);
            const zj = Number(polygon[j]?.z);
            if (!Number.isFinite(xi) || !Number.isFinite(zi) || !Number.isFinite(xj) || !Number.isFinite(zj)) continue;
            const intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function findTerritoryAtPosition(position) {
        if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
        const territorySet = findMarkerSet(bluemapApp?.mapViewer?.markers, TERRITORY_LAYER_ID);
        if (!territorySet || !territorySet.visible || !territorySet.markers) return null;

        for (const [markerId, shapeMarker] of territorySet.markers.entries()) {
            if (!shapeMarker?.visible) continue;
            const shape = shapeMarker._markerData?.shape;
            if (!Array.isArray(shape) || shape.length < 3) continue;
            if (!pointInPolygon(position.x, position.z, shape)) continue;
            const holes = shapeMarker._markerData?.holes;
            if (Array.isArray(holes) && holes.some(hole => pointInPolygon(position.x, position.z, hole))) {
                continue;
            }
            return {
                markerId,
                markerLabel: shapeMarker.data?.label || null,
            };
        }
        return null;
    }

    function onMapInteraction(event) {
        const marker = markerFromInteraction(event.detail);
        const position = mapPosition(event.detail);
        let normalizedId = normalizeTerritoryMarkerId(marker.markerId);
        let markerLabel = marker.markerLabel;
        const property = marker.markerId ? getPropertyForMarker(marker.markerId) : null;

        if (!normalizedId && !property && position) {
            const surfaceHit = findTerritoryAtPosition(position);
            if (surfaceHit) {
                normalizedId = normalizeTerritoryMarkerId(surfaceHit.markerId);
                markerLabel = surfaceHit.markerLabel;
            }
        }

        const euraGangsTerritory = normalizedId?.toLowerCase().startsWith("euragangs-zone:");

        if (euraGangsTerritory) {
            if (
                lastBeaconClick.markerId &&
                lastBeaconClick.markerId.toLowerCase() === normalizedId.toLowerCase() &&
                Date.now() - lastBeaconClick.at < 250
            ) {
                return;
            }
            emitTerritorySelection(normalizedId, position, markerLabel);
            return;
        }

        const resolved = typeof entityResolver === "function"
            ? entityResolver({ marker, position, property, raw: event.detail }) || {}
            : {};

        emit(INTERACTION_EVENT, {
            source: "bluemap",
            action: "click",
            mapId: window.BlueMapEmbed?.getState?.().mapId || null,
            markerId: marker.markerId,
            markerType: marker.markerType,
            markerLabel: marker.markerLabel,
            position,
            entityType: resolved.entityType || property?.entityType || null,
            entityId: resolved.entityId || property?.entityId || property?.id || null,
            payload: resolved.payload || property || null,
        });
    }

    function applyTheme(theme) {
        const normalized = theme === "light" ? "light" : "dark";
        document.documentElement.classList.remove("euraboard-theme-dark", "euraboard-theme-light");
        document.documentElement.classList.add("euraboard-theme-" + normalized);
        if (window.parent && window.parent !== window) {
            document.documentElement.classList.add("euraboard-embedded-hud");
        }
    }

    function adjustZoom(factor) {
        const controls = bluemapApp?.mapViewer?.controlsManager;
        if (!controls || typeof controls.distance !== "number") return false;
        const minDistance = 12;
        const maxDistance = 4000;
        controls.distance = Math.max(minDistance, Math.min(maxDistance, controls.distance * factor));
        bluemapApp?.mapViewer?.updateFrame?.();
        scheduleCollisionPass(60);
        return true;
    }

    function resetCamera() {
        if (typeof window.BlueMapEmbed?.resetCamera === "function") {
            window.BlueMapEmbed.resetCamera();
            return true;
        }
        const controls = bluemapApp?.mapViewer?.controlsManager;
        if (controls && typeof controls.reset === "function") {
            controls.reset();
            return true;
        }
        if (controls && typeof controls.distance === "number") {
            controls.distance = 420;
            bluemapApp?.mapViewer?.updateFrame?.();
            return true;
        }
        return false;
    }

    function applyTerritoryMetadata(entries) {
        territoryMetadataMap = new Map();
        territoryMetadataLowerMap = new Map();
        if (Array.isArray(entries)) {
            for (const entry of entries) {
                if (!entry || !entry.markerId) continue;
                territoryMetadataMap.set(entry.markerId, entry);
                territoryMetadataLowerMap.set(String(entry.markerId).toLowerCase(), entry);
            }
        }
        syncTerritoryOverlay();
    }

    function clearSelection() {
        selectedTerritoryMarkerId = null;
        hoveredTerritoryMarkerId = null;
        syncTerritoryOverlay();
    }

    function onHostCommand(event) {
        if (event instanceof MessageEvent && !isTrustedParentMessage(event)) return;

        const command = event.data && typeof event.data === "object" ? event.data : event.detail;
        if (!command || command.type !== HOST_COMMAND_EVENT) return;

        switch (command.command) {
            case "ping":
                if (window.parent && window.parent !== window) {
                    document.documentElement.classList.add("euraboard-embedded-hud");
                }
                emit(PONG_EVENT, {
                    source: "bluemap",
                    bridgeVersion: 7,
                    capabilities: ["regions", "beacons", "adaptive-zoom", "collision", "unknown-status", "metadata", "selection", "theme", "zoom"],
                    mapId: window.BlueMapEmbed?.getState?.().mapId || bluemapApp?.mapViewer?.map?.data?.id || null,
                });
                break;
            case "setTheme":
                applyTheme(command.theme);
                break;
            case "zoomIn":
                adjustZoom(0.72);
                break;
            case "zoomOut":
                adjustZoom(1.38);
                break;
            case "resetCamera":
                resetCamera();
                break;
            case "setView":
                window.BlueMapEmbed?.setView?.(command.view);
                break;
            case "focusMarker":
            case "selectTerritory":
                focusMarkerSmart(command.markerId);
                break;
            case "clearSelection":
                clearSelection();
                break;
            case "setTerritoryMetadata":
                applyTerritoryMetadata(command.territories);
                break;
            case "setLayerVisibility":
                ensureLayers();
                setTransientLayerVisibility(command.layerId, command.visible);
                break;
            case "refreshLayers":
                ensureLayers();
                syncTerritoryOverlay();
                break;
            case "setVisibleMarkers":
                ensureLayers();
                setVisibleMarkers(command.layerId, command.markerIds);
                break;
            case "flyTo":
                window.BlueMapEmbed?.flyTo?.(command.position, command.options || {});
                break;
        }
    }

    window.addEventListener("bluemapAppReady", onReady);
    window.addEventListener("bluemapMapChanged", onMapChanged);
    window.addEventListener("bluemapViewChanged", onViewChanged);
    window.addEventListener("bluemapMapInteraction", onMapInteraction);
    window.addEventListener("message", onHostCommand);
    window.addEventListener(HOST_COMMAND_EVENT, onHostCommand);
    window.addEventListener("resize", () => scheduleCollisionPass(150));

    window.EuraBoardBlueMapBridge = {
        version: 7,
        parentOrigin: expectedParentOrigin,
        getZoomTier() {
            return applyZoomTierAttribute();
        },
        runCollisionPass() {
            runBeaconCollisionPass();
        },
        setEntityResolver(resolver) {
            entityResolver = resolver;
        },
        reload() {
            loadedConfig = null;
            return ensureConfig().then(() => renderPropertiesForCurrentMap());
        },
        setTheme(theme) {
            applyTheme(theme);
        },
        zoomIn() {
            return adjustZoom(0.72);
        },
        zoomOut() {
            return adjustZoom(1.38);
        },
        resetCamera() {
            return resetCamera();
        },
        setView(view) {
            window.BlueMapEmbed?.setView?.(view);
        },
        focusMarker(markerId) {
            return focusMarkerSmart(markerId);
        },
        clearSelection() {
            clearSelection();
        },
        setTerritoryMetadata(territories) {
            applyTerritoryMetadata(territories);
        },
        setLayerVisibility(layerId, visible) {
            ensureLayers();
            return setTransientLayerVisibility(layerId, visible);
        },
        setVisibleMarkers(layerId, markerIds) {
            ensureLayers();
            return setVisibleMarkers(layerId, markerIds);
        },
        flyTo(position, options) {
            window.BlueMapEmbed?.flyTo?.(position, options);
        },
    };
})();
