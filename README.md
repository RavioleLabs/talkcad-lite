# TalkCAD Lite

[**Design a part**](https://raviolelabs.github.io/talkcad-lite/) · [Request the full edition](https://github.com/RavioleLabs/talkcad-lite/issues/new?template=access.yml) · [Français](FR.md) · [Example inputs](examples)

A small parametric part editor for mounting plates, circular flanges and spacers. Inspect the part in 3D, check hole locations in a dimensioned plan and export a drawing or mesh. Runs in a browser or on localhost. No account or API key.

- **3 templates** with rounded corners, a center bore, symmetrical plate holes and bolt circles.
- **5 exports** including an editable JSON format, a parametric TalkCAD document, SVG, DXF and binary STL.
- **MCP** with an interactive sketch, local command line tools and an optional shared editor.
- **Local calculations** for area, volume, surface area and the smallest distance between cuts or the outer edge. No model provider is involved.

## Quick start

The [web app](https://raviolelabs.github.io/talkcad-lite/) runs entirely in your tab. Click a template, enter dimensions in mm, drag to rotate, switch to **Plan**, then export. To continue editing another day, save **JSON · Lite**. The share button copies a URL containing the part parameters in its fragment. Share it only with intended recipients.

For the local version, install Node.js 22+, npm and Git.

```sh
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 web
```

Open the address printed in the terminal. The editor keeps a single part in memory. Ctrl+C ends the session. No background service is installed.

## MCP

### Design a separate part

Add the following entry to the existing MCP configuration of a client with stdio support.

```json
{
  "mcpServers": {
    "talkcad-lite": {
      "command": "npx",
      "args": ["--yes", "github:RavioleLabs/talkcad-lite#v1.0.0"]
    }
  }
}
```

In a TOML-based Codex configuration, the equivalent is:

```toml
[mcp_servers.talkcad_lite]
command = "npx"
args = ["--yes", "github:RavioleLabs/talkcad-lite#v1.0.0"]
```

> Design a flange 120 mm across, 8 mm thick, with a 40 mm center bore and six 7 mm holes on a 94 mm pitch circle. Show the plan and list the hole coordinates.

`talkcad_templates` describes the fields and defaults. `talkcad_design` validates one part and returns the dimensions, cuts, analytic measurements and an editable 3D link. Compatible MCP Apps hosts display an interactive plan. Changes in that preview stay within the panel until you open the resulting part. `talkcad_export` returns SVG, DXF or JSON **as text**. Use the browser or CLI for binary STL.

### Work on the same part

1. Run the `web` command above. Open `http://127.0.0.1:7314/`.
2. In **MCP**, enable sharing. Connect a Streamable HTTP client directly to `http://127.0.0.1:7314/mcp`.
3. Ask the assistant to call `talkcad_current`, change a dimension and call `talkcad_apply` with the complete updated part and the exact version it just read.
4. Review the change in the editor. Undo it if needed. Disable sharing to block further reads and writes to the shared part.

This is an opt-in, single-user loopback session. Any local client with access to the listener can read and replace the active part while sharing is on. A stale revision is rejected. Do not expose the port to a network. The public website runs independently. Use `http` in place of `web` for a stateless MCP endpoint without the editor. Both accept `--port`.

## CLI

```sh
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 inspect flange --set holes=8
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 export plate --set width=140 --format dxf --out plate.dxf
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 export spacer --format stl --out spacer.stl
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 export plate --format json --out plate.json
npx --yes github:RavioleLabs/talkcad-lite#v1.0.0 export plate.json --format talkcad --out plate.talkcad.json
```

A template name or Lite JSON file supplies the input. Existing files are never overwritten. The default plate has a center bore and four mounting holes. Set `bore=0` and `holes=0` for a blank plate.

## Geometry and limits

| Field | Convention |
| --- | --- |
| `width`, `height` or `diameter` | Outside dimensions, 1–1,000 mm |
| `thickness` | Extrusion along +Z, 0.1–500 mm |
| `bore` | Center diameter. Zero omits the cut |
| `holes` | 0, 2 or 4 plate mounting holes, or 3–24 equally spaced flange holes starting at +X |
| `inset` | Plate edge to hole center. Two holes sit on the horizontal centerline |
| `holeDiameter`, `pitchDiameter` | Drill diameter and flange pitch circle diameter |
| `corner` | Outer corner radius of the plate |

Dimensions allow three decimal places. The profile origin is centered on XY. The geometry validator enforces a 0.05 mm separation between cuts and boundaries. This is a geometric tolerance only. It does not assess strength, fit, loads, material or manufacturability. Check all dimensions and process constraints before use.

SVG and DXF preserve analytic circles and arcs. STL approximates curved walls with triangles. Set your importer to mm. Preview color is cosmetic. **JSON · TalkCAD** contains a single parametric sketch and extrusion for the full edition. **JSON · Lite** is the format accepted by this editor.

## Development

```sh
npm ci
npm test
npm run build
node bin/cli.mjs web
```

[`src/part.mjs`](src/part.mjs) implements parameter validation and analytic measurements. [`src/profile.mjs`](src/profile.mjs) provides exact drawing exporters and tessellation. [`src/mesh.mjs`](src/mesh.mjs) builds indexed geometry and STL. Tests verify manifold edges, normals, volumes, invalid inputs, stale writes and MCP round trips. The browser build and MCP panel are included for direct use.

## Full edition

[Request a demo, evaluation or business discussion](https://github.com/RavioleLabs/talkcad-lite/issues/new?template=access.yml). Requests are public. Use the categories provided and keep designs, client names, account details and private contact information out of issues. Access is reviewed individually.

**MIT** applies to TalkCAD Lite, including commercial use of this code. The full TalkCAD product, services and brand are separate. [Panel notices](NOTICES.txt) · [Viewer and font notices](docs/NOTICES.txt).
