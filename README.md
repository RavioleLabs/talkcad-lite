# TalkCAD MCP

**Your own Claude or Codex does CAD.** Say the part, watch it being built in your browser, get its dimensioned drawing, export STEP or STL.

[TalkCAD](https://talkcad.raviolelabs.com) is a parametric CAD on the web, free for public parts, with no AI of its own. This is the open-source MCP server that connects yours to it. You run it on your own computer, and the files it exports are saved there.

![TalkCAD: a motor bracket built from one sentence](docs/part.png)

## The short way, without this repository

Most people do not need to install anything.

The address is the same for everybody: `https://talkcad.raviolelabs.com/mcp`

- **Claude**, on the web or in the app: Customize, Connectors, + Add, Add custom connector, paste the address.
- **Codex**, in the app: Settings, MCP servers, Add server, Streamable HTTP, paste the address, then Authenticate.
- **Claude Code**: `claude mcp add --transport http -s user talkcad https://talkcad.raviolelabs.com/mcp`, then `claude mcp login talkcad`
- **Codex CLI**: `codex mcp add talkcad --url https://talkcad.raviolelabs.com/mcp`

A TalkCAD page opens: create your account, or sign in, and accept. Then ask for a part in your chat: `In TalkCAD, make an L bracket for a NEMA 17 motor`. [Every step, with pictures](https://talkcad.raviolelabs.com/connect).

## Run it on your own computer

Use this server instead when you want exports saved straight into your project, when your AI only takes local MCP servers, or when you want to read and change what it does.

You need [uv](https://docs.astral.sh/uv/getting-started/installation/), Git and your personal TalkCAD address: sign in to TalkCAD, click **Connect your AI**, then **Other**. Replace `YOUR_ADDRESS` with it.

Claude Code:

```sh
claude mcp add talkcad -s user -- uvx --from git+https://github.com/RavioleLabs/talkcad-lite talkcad-mcp YOUR_ADDRESS
```

Codex:

```sh
codex mcp add talkcad -- uvx --from git+https://github.com/RavioleLabs/talkcad-lite talkcad-mcp YOUR_ADDRESS
```

Claude Desktop, and other clients that take a JSON configuration:

```json
{
  "mcpServers": {
    "talkcad": {
      "command": "uvx",
      "args": ["--from", "git+https://github.com/RavioleLabs/talkcad-lite", "talkcad-mcp", "YOUR_ADDRESS"]
    }
  }
}
```

The address is the key to your space: whoever has it can open and change your parts. Keep it out of files you share.

## Working together

- **From your chat:** `In TalkCAD, on part Q4M2: add four M6 holes at the corners`. Every part shows its code at the top of the page. Without a code, your AI takes the part on your screen.
- **From the page:** say `Work with me in TalkCAD`, then write under the part. Your AI listens, builds in front of you and answers there.

You can change anything by hand at the same time. Your AI sees what you did.

![The dimensioned drawing of the same part](docs/drawing.png)

## Tools

| Tool | What it does |
| --- | --- |
| `cad_active`, `cad_open`, `cad_list` | The part on your screen, the page, the parts and their codes |
| `cad_listen`, `cad_reply`, `cad_ask` | What you write in the page, its answer, a question with buttons |
| `cad_guide`, `cad_create`, `cad_apply` | The manual, a new part, changes (all or nothing, with a report) |
| `cad_describe`, `cad_render`, `cad_measure`, `cad_face_info`, `cad_selection`, `cad_point` | Read the part, look at it, measure it, see what you selected, point at a face |
| `cad_drawing`, `cad_drawing_edit` | Read and lay out the drawing |
| `cad_export` | STEP, STL or the drawing as SVG, saved on your computer |
| `cad_attachment` | The sketches, photos and PDFs you attached in the page |
| `cad_history`, `cad_undo`, `cad_redo`, `cad_get_document` | Past changes and the part's document |

Review every part and drawing before you make it. TalkCAD checks what the drawing says about the shape, not strength, material or how the part will be made.

## What is open, and what is not

This MCP server is open source, under the [MIT license](LICENSE). The CAD itself (geometry, drawings, the page) runs at talkcad.raviolelabs.com and is not in this repository. Parts made for free are public, under CC BY 4.0. Private parts are a paid option.

The local plate, flange and spacer editor that used to live here stays available at the [v1.1.1 tag](https://github.com/RavioleLabs/talkcad-lite/tree/v1.1.1).

## Development

```sh
git clone https://github.com/RavioleLabs/talkcad-lite && cd talkcad-lite
uv run python -m unittest discover -s tests
```
