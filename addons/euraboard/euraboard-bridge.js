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
    const PERSISTENT_LAYER_IDS = [PROPERTY_LAYER_ID, LABEL_LAYER_ID];

    let entityResolver = null;
    let loadedConfig = null;
    let propertiesByMap = new Map();
    let propertyIndex = new Map();
    let bluemapApp = null;
    let propertyLayer = null;
    let labelLayer = null;
    let guardedMarkerRoot = null;
    let expectedParentOrigin = null;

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
        const hit = detail?.hit;
        const point = hit?.pointOnLine || hit?.point || null;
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
            return originalUpdate(data, keep);
        };
        guardedMarkerRoot = root;
        propertyLayer = null;
        labelLayer = null;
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

    function setTransientLayerVisibility(layerId, visible) {
        // Les écrans EuraBoard ont des couches différentes. Leur visibilité ne
        // doit jamais contaminer un autre écran via le localStorage BlueMap.
        try {
            localStorage.removeItem("bluemap-markerset-" + encodeURIComponent(layerId) + "-visible");
        } catch {
            // Le stockage peut être bloqué par le navigateur ; la vue reste pilotable.
        }
        const markerSet = findMarkerSet(bluemapApp?.mapViewer?.markers, layerId);
        if (!markerSet) return false;
        markerSet.visible = Boolean(visible);
        return true;
    }

    function setVisibleMarkers(layerId, markerIds) {
        const markerSet = findMarkerSet(bluemapApp?.mapViewer?.markers, layerId);
        if (!markerSet) return false;
        const allowed = new Set(Array.isArray(markerIds) ? markerIds : []);
        markerSet.markers?.forEach((marker, markerId) => {
            marker.visible = allowed.has(markerId);
        });
        return true;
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
        const hex = property.color || "#246fff";
        const bigint = parseInt(hex.replace("#", ""), 16);
        return {
            r: (bigint >> 16) & 255,
            g: (bigint >> 8) & 255,
            b: bigint & 255,
            a: alpha,
        };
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
    }

    function onReady(event) {
        bluemapApp = event.detail.app;
        ensureConfig()
            .then(() => {
                renderPropertiesForCurrentMap();
                emit(READY_EVENT, {
                    source: "bluemap",
                    mapId: event.detail.map?.id || null,
                    apiVersion: event.detail.api?.version || null,
                });
            })
            .catch(error => console.error("[EuraBoardBlueMapBridge]", error));
    }

    function onMapChanged(event) {
        renderPropertiesForCurrentMap();
        window.setTimeout(renderPropertiesForCurrentMap, 150);
        emit(MAP_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
        });
    }

    function onViewChanged(event) {
        // La vue change de caméra mais pas de carte : conserver les MarkerSet
        // évite de recréer des centaines de marqueurs pendant l'animation 2D.
        ensureLayers();
        emit(VIEW_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
            view: event.detail.view || null,
        });
    }

    function onMapInteraction(event) {
        const marker = markerFromInteraction(event.detail);
        const position = mapPosition(event.detail);
        const property = marker.markerId ? getPropertyForMarker(marker.markerId) : null;
        const euraGangsTerritory = marker.markerId?.startsWith("euragangs-zone:");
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
            entityType: resolved.entityType || property?.entityType || (euraGangsTerritory ? "territory" : null),
            entityId: resolved.entityId || property?.entityId || property?.id || (euraGangsTerritory ? marker.markerId : null),
            payload: resolved.payload || property || (euraGangsTerritory ? { markerId: marker.markerId, label: marker.markerLabel } : null),
        });
    }

    function applyTheme(theme) {
        const normalized = theme === "light" ? "light" : "dark";
        document.documentElement.classList.remove("euraboard-theme-dark", "euraboard-theme-light");
        document.documentElement.classList.add("euraboard-theme-" + normalized);
        document.documentElement.classList.add("euraboard-embedded-hud");
    }

    function adjustZoom(factor) {
        const controls = bluemapApp?.mapViewer?.controlsManager;
        if (!controls || typeof controls.distance !== "number") return false;
        const minDistance = 12;
        const maxDistance = 4000;
        controls.distance = Math.max(minDistance, Math.min(maxDistance, controls.distance * factor));
        bluemapApp?.mapViewer?.updateFrame?.();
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

    function onHostCommand(event) {
        if (event instanceof MessageEvent && !isTrustedParentMessage(event)) return;

        const command = event.data && typeof event.data === "object" ? event.data : event.detail;
        if (!command || command.type !== HOST_COMMAND_EVENT) return;

        switch (command.command) {
            case "ping":
                emit(PONG_EVENT, {
                    source: "bluemap",
                    bridgeVersion: 5,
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
                window.BlueMapEmbed?.focusMarker?.(command.markerId);
                break;
            case "setLayerVisibility":
                ensureLayers();
                setTransientLayerVisibility(command.layerId, command.visible);
                break;
            case "refreshLayers":
                ensureLayers();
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

    window.EuraBoardBlueMapBridge = {
        version: 5,
        parentOrigin: expectedParentOrigin,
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
            return window.BlueMapEmbed?.focusMarker?.(markerId) || false;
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
