// The InkNote connector for the Claude desktop app (an MCP server over stdio). Claude Desktop starts it with InkNote's
// own runtime (ELECTRON_RUN_AS_NODE). It passes each tool call to the running InkNote app over a local, secret line,
// and starts InkNote if it is not open. Nothing but protocol messages may be written to stdout.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const DATA = process.env.INKNOTE_DATA || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'InkNote', 'Data');
const VERSION = '3.0.0';

const pt = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const TOOLS = [
  { name: 'get_context', description: 'Start here. What is open in InkNote: the page (id, title, kind), the area the user is looking at (page units: x right, y down), what the user has selected (selected text in a text box, or selected items), and counts of what is on the page.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_pages', description: 'All pages in the InkNote notebook, nested (id, title, depth, parent_id).', inputSchema: { type: 'object', properties: {} } },
  { name: 'open_page', description: 'Open a page in InkNote (the user sees it switch).', inputSchema: { type: 'object', properties: { page_id: { type: 'string' } }, required: ['page_id'] } },
  { name: 'read_page', description: 'Everything on the open page (or the given page, which is then opened): text boxes as markdown with ids and positions, tables, diagram shapes and connectors, comments, where handwriting/ink is, and PDF sheets. Text that is struck through as a pending deletion is left out.', inputSchema: { type: 'object', properties: { page_id: { type: 'string' }, include_ink: { type: 'boolean', description: 'List every ink area instead of the first 40.' } } } },
  { name: 'read_pdf_text', description: 'The words on PDF pages of the open PDF document, line by line. pages are sheet numbers starting at 1 (default: the first 5).', inputSchema: { type: 'object', properties: { pages: { type: 'array', items: { type: 'integer' } } } } },
  { name: 'look', description: 'A picture of what the user sees on the canvas right now. Use it to read handwriting, check drawings, or see your work in place.', inputSchema: { type: 'object', properties: {} } },
  { name: 'replace_selection', description: 'Replace the text the user selected in InkNote with new text. Shown live as Claude\'s tracked change (old text struck through, new text underlined) that the user can accept or reject.', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'edit_text', description: 'Replace exact text inside a text box (find must match the box\'s current visible text; occurrence picks the n-th match, 0 = first). Use an empty replace to delete. Tracked as Claude\'s change.', inputSchema: { type: 'object', properties: { box_id: { type: 'string' }, find: { type: 'string' }, replace: { type: 'string' }, occurrence: { type: 'integer' } }, required: ['box_id', 'find', 'replace'] } },
  { name: 'rewrite_text_box', description: 'Give a text box its new full content as markdown. The box stays where it is and only what differs changes (as Claude\'s tracked changes, word by word); unchanged paragraphs are left alone. Use this to edit an existing box, never delete it and add a new one.', inputSchema: { type: 'object', properties: { box_id: { type: 'string' }, markdown: { type: 'string' } }, required: ['box_id', 'markdown'] } },
  { name: 'append_to_text_box', description: 'Add markdown content at the end of a text box, as Claude\'s tracked insertion.', inputSchema: { type: 'object', properties: { box_id: { type: 'string' }, markdown: { type: 'string' } }, required: ['box_id', 'markdown'] } },
  { name: 'add_text_box', description: 'Add a new text box with markdown (headings #, lists -, numbered lists 1., to-dos - [ ] / - [x], **bold**, *italic*, `code`, code fences, > quotes, | tables |). Without x/y it goes in a free spot in view. width in page units (optional).', inputSchema: { type: 'object', properties: { markdown: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' } }, required: ['markdown'] } },
  { name: 'add_table', description: 'Add a NEW table (only when the user wants a new one; to change a table use edit_table). A real InkNote table (resizable, editable cells). rows: list of rows, each a list of cell texts; header: first row is a header row.', inputSchema: { type: 'object', properties: { rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } }, header: { type: 'boolean' }, x: { type: 'number' }, y: { type: 'number' } }, required: ['rows'] } },
  { name: 'edit_table', description: 'Change an existing table in place (never delete and re-add it). rows: the full new contents (list of rows of cell texts); unchanged cells keep their formatting, changed cells are updated, new rows and columns are inserted where they belong (columns are matched by the header row) and missing ones removed. Or cells: [{row, col, text}] to set single cells (0-based). Optional look: header, first_column, total_row (booleans), style (grid, banded, bandcol, minimal, lines, solid, boxed, plain), accent (#rrggbb, empty for the theme colour).', inputSchema: { type: 'object', properties: { table_id: { type: 'string' }, rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } }, cells: { type: 'array', items: { type: 'object', properties: { row: { type: 'integer' }, col: { type: 'integer' }, text: { type: 'string' } }, required: ['row', 'col', 'text'] } }, header: { type: 'boolean' }, first_column: { type: 'boolean' }, total_row: { type: 'boolean' }, style: { type: 'string' }, accent: { type: 'string' } }, required: ['table_id'] } },
  { name: 'edit_shapes', description: 'Change existing diagram shapes in place by id: text, type, fill, stroke, tc (text colour), fs (font size), x, y, w, h.', inputSchema: { type: 'object', properties: { shapes: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' }, type: { type: 'string' }, fill: { type: 'string' }, stroke: { type: 'string' }, tc: { type: 'string' }, fs: { type: 'number' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, required: ['id'] } } }, required: ['shapes'] } },
  { name: 'add_diagram', description: 'Add diagram shapes and connectors (flowcharts, mind maps, org charts). Each shape: key (your own name to connect by), type (rect, round, pill, ellipse, diamond, para, hex, cyl, note, actor, entity, text), text, optional x, y, w, h, fill, stroke, tc (text colour), fs (font size). Without x/y shapes are laid out in rows of three. Connectors: from and to (shape keys or ids), optional text, arrow (default true), dashed.', inputSchema: { type: 'object', properties: { shapes: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, type: { type: 'string' }, text: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' }, fill: { type: 'string' }, stroke: { type: 'string' }, tc: { type: 'string' }, fs: { type: 'number' } } } }, connectors: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, text: { type: 'string' }, arrow: { type: 'boolean' }, dashed: { type: 'boolean' } }, required: ['from', 'to'] } } }, required: ['shapes'] } },
  { name: 'draw', description: 'Draw ink (pen strokes), shown being drawn. Each stroke has points [[x,y],...] or svg_path (an SVG path d string, e.g. "M0 0 C 50 -40 100 40 150 0"), optional color (#rrggbb) and width. origin_x/origin_y shift every stroke (draw in your own coordinates around 0,0, then place it).', inputSchema: { type: 'object', properties: { strokes: { type: 'array', items: { type: 'object', properties: { points: { type: 'array', items: pt }, svg_path: { type: 'string' }, color: { type: 'string' }, width: { type: 'number' } } } }, color: { type: 'string' }, width: { type: 'number' }, origin_x: { type: 'number' }, origin_y: { type: 'number' } }, required: ['strokes'] } },
  { name: 'add_comment', description: 'Add a comment: on a quote inside a text box (box_id + quote), on a box (box_id), on any items such as shapes, tables or ink (item_ids), or pinned at x, y.', inputSchema: { type: 'object', properties: { text: { type: 'string' }, box_id: { type: 'string' }, quote: { type: 'string' }, item_ids: { type: 'array', items: { type: 'string' } }, x: { type: 'number' }, y: { type: 'number' } }, required: ['text'] } },
  { name: 'move_items', description: 'Move items (text boxes, tables, shapes, ink strokes) by dx, dy page units.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, dx: { type: 'number' }, dy: { type: 'number' } }, required: ['ids'] } },
  { name: 'delete_items', description: 'Remove items by id, only when the user wants them gone. To change an item, edit it in place instead (edit_text, rewrite_text_box, edit_table, edit_shapes). Removals are listed in the user\'s Review pane so they can be brought back.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
  { name: 'create_page', description: 'Make a new page (optionally inside parent_id) with optional markdown content, and open it.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, markdown: { type: 'string' }, parent_id: { type: 'string' } }, required: ['title'] } }
];
const INSTRUCTIONS = 'InkNote is the user\'s note-taking app (text boxes, ink, diagrams, PDFs on an infinite canvas). Call get_context first. Everything you change appears live and is recorded under the author "Claude" for the user to accept or reject in Review, so make focused edits. To change something already on the page, edit that same item in place: replace_selection or edit_text for wording, rewrite_text_box for bigger rewrites of a text box, edit_table for tables, edit_shapes for shapes. Never delete an item and add a new one to change it. Add new items (in free space) only when the user asks for something new. Use look to see handwriting or check the result.';

const bridge = () => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'claude-bridge.json'), 'utf8')); } catch (e) { return null; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function post(b, body) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port: b.port, path: '/call', method: 'POST', headers: { 'content-type': 'application/json', 'x-inknote-token': b.token } }, rs => {
      let d = ''; rs.setEncoding('utf8'); rs.on('data', c => { d += c; }); rs.on('end', () => { if (rs.statusCode !== 200) return rej(new Error('status ' + rs.statusCode)); try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    });
    r.on('error', rej); r.setTimeout(150000, () => r.destroy(new Error('InkNote took too long to answer.'))); r.end(JSON.stringify(body));
  });
}
function launch() {   // open InkNote when it is not running
  try { const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE; spawn(process.execPath, [], { detached: true, stdio: 'ignore', env, windowsHide: false }).unref(); } catch (e) { }
}
async function call(tool, args) {
  let b = bridge();
  if (b) { try { return await post(b, { tool, args }); } catch (e) { if (!/ECONNREFUSED|status 403|ECONNRESET/.test(String(e && e.message))) return { error: String(e.message || e) }; } }
  launch();
  for (let i = 0; i < 60; i++) { await sleep(500); const nb = bridge(); if (nb && (!b || nb.token !== b.token)) { await sleep(1500); try { return await post(nb, { tool, args }); } catch (e) { } } }
  return { error: 'InkNote could not be reached. Please open InkNote and try again.' };
}

const send = m => process.stdout.write(JSON.stringify(m) + '\n');
async function handle(m) {
  if (!m || typeof m !== 'object') return;
  const reply = result => m.id !== undefined && send({ jsonrpc: '2.0', id: m.id, result });
  switch (m.method) {
    case 'initialize': return reply({ protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'inknote', title: 'InkNote', version: VERSION }, instructions: INSTRUCTIONS });
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS });
    case 'tools/call': {
      const p = m.params || {}, r = await call(p.name, p.arguments || {}), content = [];
      if (r.image) content.push({ type: 'image', data: r.image, mimeType: 'image/png' });
      const v = r.error ? r.error : r.result; content.push({ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) });
      return reply({ content, isError: !!r.error });
    }
    case 'resources/list': return reply({ resources: [] });
    case 'prompts/list': return reply({ prompts: [] });
    default: if (m.id !== undefined && m.method) send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found: ' + m.method } });
  }
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; let m; try { m = JSON.parse(line); } catch (e) { continue; } handle(m).catch(e => m.id !== undefined && send({ jsonrpc: '2.0', id: m.id, error: { code: -32603, message: String(e && e.message || e) } })); } });
process.stdin.on('end', () => process.exit(0));
