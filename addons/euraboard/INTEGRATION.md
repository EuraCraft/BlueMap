# EuraBoard BlueMap Integration

This document is the operational guide for embedding BlueMap inside the EuraBoard dashboard.

## Target Experience

BlueMap is used as a map rendering engine. EuraBoard owns the surrounding dashboard, business panels, filters, permissions, and selected entity state.

The embedded BlueMap UI should therefore stay minimal:

- no public player list
- no player follow view
- compact map controls only
- native EuraGangs territory markers rendered as business objects
- all map events forwarded to the parent dashboard
- all dashboard commands accepted through the bridge

## Runtime Architecture

```mermaid
flowchart LR
  A["EuraBoard dashboard"] -->|"iframe /bluemap/index.html"| B["EuraBoard Next proxy"]
  B -->|"HTTP upstream"| C["BlueMap webserver :8100"]
  C --> D["BlueMap webapp"]
  D --> E["euraboard-bridge.js"]
  E -->|"postMessage events"| A
  A -->|"postMessage commands"| E
  E --> F["Native BlueMap marker sets"]
  G["EuraGangs"] -->|"sync euragangs-territories"| F
```

Production should not iframe `http://164.132.5.166:8100` directly from an HTTPS dashboard. Route BlueMap through EuraBoard or another HTTPS reverse proxy.

Recommended EuraBoard variables:

```env
NEXT_PUBLIC_BLUEMAP_URL=/bluemap/index.html
BLUEMAP_PROXY_TARGET=http://164.132.5.166:8100
```

## BlueMap Webapp Settings

The BlueMap webapp must load the addon assets from `settings.json`.

```hocon
embedded-mode: true
disable-hash-update: true
disable-popup-marker: true
load-player-markers: false
hide-map-menu: true
hide-marker-menu: true
hide-players-menu: true
hide-settings-menu: true
hide-info-menu: true
allowed-views: ["perspective", "flat"]

limited-hires-bounds: {
  enabled: true
  min-x: -1500
  max-x: 1500
  min-z: -1500
  max-z: 1500
  lowres-pixel-size: 24
}

scripts: [
  "addons/euraboard/euraboard-bridge.js"
]

styles: [
  "addons/euraboard/euraboard-map.css"
]
```

`load-player-markers: false` stops player polling and marker creation. `hide-players-menu: true` hides any player UI surface. The native webapp also disables `freeFlightView` when either option is active, so the player-style view cannot be reached through the toolbar, settings menu, or URL hash.

`limited-hires-bounds` restricts high-resolution / 3D tile loading in the browser. Outside that rectangle, BlueMap keeps rendering the low-resolution layer only, so the panel remains intentionally blurred for viewers. This is a webapp display control, not access control for raw tile files.

## Addon Assets

The addon web assets are:

- `euraboard-bridge.js`: bridge between BlueMap and EuraBoard
- `euraboard-map.css`: EuraBoard marker styling
- `euraboard.config.json`: bridge configuration
- `properties.json`: catalogue optionnel, vide par défaut ; aucune donnée de démonstration

During deployment, these files must exist under the BlueMap webroot:

```text
bluemap/web/addons/euraboard/euraboard-bridge.js
bluemap/web/addons/euraboard/euraboard-map.css
bluemap/web/addons/euraboard/euraboard.config.json
bluemap/web/addons/euraboard/properties.json
```

## Bridge Events

The bridge emits both local `CustomEvent`s and parent `postMessage` events. EuraBoard should listen to `message` events from the BlueMap iframe.

### `euraboard:bluemap.ready`

Emitted after BlueMap and EuraBoard layers are ready.

```json
{
  "type": "euraboard:bluemap.ready",
  "detail": {
    "source": "bluemap",
    "mapId": "greenfield",
    "apiVersion": 1
  }
}
```

### `euraboard:bluemap.map.changed`

Emitted after a BlueMap map switch.

```json
{
  "type": "euraboard:bluemap.map.changed",
  "detail": {
    "source": "bluemap",
    "mapId": "greenfield"
  }
}
```

### `euraboard:bluemap.view.changed`

Emitted after switching between `perspective` and `flat`.

```json
{
  "type": "euraboard:bluemap.view.changed",
  "detail": {
    "source": "bluemap",
    "mapId": "greenfield",
    "view": "flat"
  }
}
```

### `euraboard:map-interaction`

Emitted when the user clicks a marker or map object.

```json
{
  "type": "euraboard:map-interaction",
  "detail": {
    "source": "bluemap",
    "action": "click",
    "mapId": "greenfield",
    "markerId": "euragangs-zone:Greenfield:zone_militaire",
    "markerType": "shape",
    "markerLabel": "Zone militaire",
    "position": { "x": 128, "y": 72, "z": -240 },
    "entityType": "territory",
    "entityId": "euragangs-zone:Greenfield:zone_militaire",
    "payload": {}
  }
}
```

## Dashboard Commands

EuraBoard sends commands to the iframe with `postMessage`.

```ts
iframe.contentWindow?.postMessage(
  {
    type: "euraboard:bluemap.command",
    command: "setView",
    view: "flat"
  },
  blueMapOrigin
);
```

Supported commands:

| Command | Payload | Effect |
| --- | --- | --- |
| `setView` | `{ view: "flat" | "perspective" }` | Switches BlueMap camera mode |
| `focusMarker` | `{ markerId: string }` | Moves camera to a marker |
| `setLayerVisibility` | `{ layerId: string, visible: boolean }` | Shows or hides a marker layer |
| `flyTo` | `{ position, options }` | Moves camera to coordinates |

The bridge trusts only messages from the iframe parent origin inferred from `document.referrer`. If BlueMap is opened standalone, local API calls through `window.EuraBoardBlueMapBridge` still work.

## Marqueurs EuraGangs

EuraGangs est l'unique producteur du marker set natif `euragangs-territories`.
L'identifiant suit `euragangs-zone:<monde>:<zone>` et doit être identique à la valeur
`board_gang_area.bluemap_marker_id`. Les formes viennent des régions WorldGuard, le
propriétaire vient de GangsPlus et l'état contesté vient du CTF actif. Le bridge reconnaît
ces identifiants comme des entités `territory` sans catalogue JSON intermédiaire.

## Property Data Format

`properties.json` reste pris en charge pour de futures propriétés réelles, mais le fichier
livré contient un tableau vide. Il ne doit jamais servir de fallback aux territoires.

```json
{
  "properties": [
    {
      "id": "city_hall",
      "mapId": "greenfield",
      "entityType": "property",
      "entityId": "city_hall",
      "label": "City Hall",
      "price": "Admin",
      "color": "#3578ff",
      "position": { "x": 128, "y": 72, "z": -240 },
      "geometry": {
        "kind": "shape",
        "shapeY": 72,
        "shape": [
          { "x": 100, "z": -260 },
          { "x": 150, "z": -260 },
          { "x": 150, "z": -220 },
          { "x": 100, "z": -220 }
        ]
      }
    }
  ]
}
```

Use `geometry.kind: "shape"` for zones, `"extrude"` for volumes, and omit `geometry` for simple HTML chips.

## Deployment Checklist

1. Build the BlueMap webapp:

```bash
cd /Users/tristan_chass/Desktop/Dev/BlueMap/common/webapp
npm run build
```

2. Deploy `common/webapp/dist` into the BlueMap webroot, or rebuild the BlueMap artifact that packages the webapp.

3. Copy addon assets into the BlueMap webroot:

```bash
mkdir -p bluemap/web/addons/euraboard
cp addons/euraboard/src/main/resources/web/* bluemap/web/addons/euraboard/
```

The addon also writes these files at startup. It updates an existing file when the resource bundled in the jar differs from the file already present in BlueMap's webroot. This matters for `euraboard-bridge.js`: older addon builds only copied missing files, so restarting the server could keep serving a stale bridge.

4. Confirm from EuraBoard:

```bash
curl -I https://reverb.euracraft.fr/bluemap/index.html
curl -I https://reverb.euracraft.fr/bluemap/settings.json
curl -I https://reverb.euracraft.fr/bluemap/addons/euraboard/euraboard-bridge.js
```

5. In the dashboard diagnostic, expected healthy state:

```text
settings: ok
bridge: ok
mixed-content: absent
Bridge: actif
```

## Troubleshooting

### Black map in EuraBoard

Most common cause: HTTPS dashboard iframing HTTP BlueMap. Use `/bluemap/index.html` through the EuraBoard proxy or expose BlueMap through HTTPS.

### `settings.json` fails

Check that `/bluemap/settings.json` returns JSON through the same origin used by the iframe.

### Bridge timeout

Check that `settings.json` includes:

```hocon
scripts: [
  "addons/euraboard/euraboard-bridge.js"
]
```

Then verify the asset is reachable:

```bash
curl -I https://reverb.euracraft.fr/bluemap/addons/euraboard/euraboard-bridge.js
```

### Player UI still visible

Verify all three conditions:

- deployed webapp bundle contains the latest native UI changes
- `settings.json` has `load-player-markers: false`
- `settings.json` has `hide-players-menu: true`

Hard-refresh the browser after deploy, because BlueMap assets are cacheable.
