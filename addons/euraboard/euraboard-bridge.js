(function () {
    const READY_EVENT = "euraboard:bluemap.ready";
    const MAP_EVENT = "euraboard:bluemap.map.changed";
    const VIEW_EVENT = "euraboard:bluemap.view.changed";
    const INTERACTION_EVENT = "euraboard:map-interaction";

    let entityResolver = null;

    function emit(name, detail) {
        window.dispatchEvent(new CustomEvent(name, { detail }));
    }

    function markerFromInteraction(detail) {
        const intersections = detail?.intersections || [];
        for (const entry of intersections) {
            let object = entry.object;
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
        if (!point) return null;
        return {
            x: point.x,
            y: point.y,
            z: point.z,
        };
    }

    function onReady(event) {
        emit(READY_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
            apiVersion: event.detail.api?.version || null,
        });
    }

    function onMapChanged(event) {
        emit(MAP_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
        });
    }

    function onViewChanged(event) {
        emit(VIEW_EVENT, {
            source: "bluemap",
            mapId: event.detail.map?.id || null,
            view: event.detail.view || null,
        });
    }

    function onMapInteraction(event) {
        const marker = markerFromInteraction(event.detail);
        const position = mapPosition(event.detail);
        const resolved = typeof entityResolver === "function"
            ? entityResolver({ marker, position, raw: event.detail }) || {}
            : {};

        emit(INTERACTION_EVENT, {
            source: "bluemap",
            action: "click",
            mapId: window.BlueMapEmbed?.getState?.().mapId || null,
            markerId: marker.markerId,
            markerType: marker.markerType,
            markerLabel: marker.markerLabel,
            position,
            entityType: resolved.entityType || null,
            entityId: resolved.entityId || null,
            payload: resolved.payload || null,
        });
    }

    window.addEventListener("bluemapAppReady", onReady);
    window.addEventListener("bluemapMapChanged", onMapChanged);
    window.addEventListener("bluemapViewChanged", onViewChanged);
    window.addEventListener("bluemapMapInteraction", onMapInteraction);

    window.EuraBoardBlueMapBridge = {
        version: 1,
        setEntityResolver(resolver) {
            entityResolver = resolver;
        },
        setView(view) {
            window.BlueMapEmbed?.setView?.(view);
        },
        focusMarker(markerId) {
            return window.BlueMapEmbed?.focusMarker?.(markerId) || false;
        },
        setLayerVisibility(layerId, visible) {
            return window.BlueMapEmbed?.setLayerVisibility?.(layerId, visible) || false;
        },
        flyTo(position, options) {
            window.BlueMapEmbed?.flyTo?.(position, options);
        },
    };
})();
