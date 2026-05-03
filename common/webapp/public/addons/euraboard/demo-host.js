const frame = document.getElementById("bluemap-frame");
const propertyCard = document.getElementById("property-card");
const toggleLabelsButton = document.getElementById("toggle-labels");

let labelsVisible = true;

function sendCommand(command) {
    frame.contentWindow.postMessage(command, "*");
}

function renderProperty(detail) {
    const property = detail.payload;
    if (!property) {
        propertyCard.className = "property-card empty";
        propertyCard.innerHTML = '<div class="empty-state">Click a property on the map.</div>';
        return;
    }

    propertyCard.className = "property-card";
    propertyCard.innerHTML = `
        <h2>${property.label || property.id}</h2>
        <div>${property.description || "Strategic asset connected to EuraBoard."}</div>
        <div class="property-meta">
            <div><span>Entity</span><strong>${detail.entityId || property.id}</strong></div>
            <div><span>Type</span><strong>${detail.entityType || property.entityType || "property"}</strong></div>
            <div><span>Price</span><strong>${property.price || "N/A"}</strong></div>
            <div><span>Map</span><strong>${property.mapId || "world"}</strong></div>
        </div>
    `;
}

window.addEventListener("message", event => {
    const message = event.data;
    if (!message || typeof message !== "object") return;

    if (message.type === "euraboard:map-interaction") {
        renderProperty(message.detail);
    }
});

document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
        sendCommand({
            type: "euraboard:bluemap.command",
            command: "setView",
            view: button.dataset.view,
        });
    });
});

toggleLabelsButton.addEventListener("click", () => {
    labelsVisible = !labelsVisible;
    sendCommand({
        type: "euraboard:bluemap.command",
        command: "setLayerVisibility",
        layerId: "euraboard-property-labels",
        visible: labelsVisible,
    });
});
