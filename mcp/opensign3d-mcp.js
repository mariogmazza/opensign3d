#!/usr/bin/env node
/**
 * OpenSign3D MCP server (stub-plus): dependency-free Node MCP server over
 * stdio (JSON-RPC 2.0). Exposes tools to generate a sign design JSON,
 * estimate a bill of materials, and list export formats.
 *
 * Run:  node mcp/opensign3d-mcp.js
 * The heavy geometry lives in the browser app (js/geometry.js); this server
 * mirrors its parameter model and BOM maths so agents can spec a sign and
 * hand the design JSON to the web app or a fabrication pipeline.
 */
'use strict';

const readline = require('readline');

const DEFAULTS = {
  text: 'OPEN',
  heightMm: 150,
  depthMm: 60,
  wallMm: 2.4,
  baseMm: 3,
  faceMm: 3,
  toleranceMm: 0.3,
  spacingMm: 0,
  target: 'printer', // printer | laser | hybrid
  colors: { shell: '#2f6fed', base: '#39424f', face: '#f5f7fa' }
};

const FORMATS = [
  { id: '3mf', name: '3MF', colour: true, parts: true, notes: 'Vendor-neutral, named objects (Channel_Shell, Back_Base, Diffuser_Face) with basematerials RGB colours. Recommended for 3D printing.' },
  { id: 'stl', name: 'STL (binary)', colour: false, parts: 'per-file', notes: 'Geometry only. STL cannot store colours or part names.' },
  { id: 'dxf', name: 'DXF (R12-style)', colour: false, parts: false, notes: '2D closed LWPOLYLINE outlines for laser/CNC. No Z-depth, no materials.' },
  { id: 'svg', name: 'SVG', colour: false, parts: false, notes: '2D vector outlines in mm for laser/CNC. No Z-depth, no materials.' },
  { id: 'step', name: 'STEP AP214', colour: false, parts: true, notes: 'Faceted B-Rep export (experimental).' },
  { id: 'zip', name: 'ZIP fabrication package', colour: true, parts: true, notes: '3MF + per-part STLs + DXF + SVG + BOM.txt.' }
];

function generateDesign(input = {}) {
  const d = { ...DEFAULTS, ...input, colors: { ...DEFAULTS.colors, ...(input.colors || {}) } };
  // Rough advance model for planning only: ~0.62 x height per glyph.
  const glyphCount = [...d.text].filter(c => c !== ' ').length;
  const estWidth = [...d.text].reduce((w, c) => w + (c === ' ' ? d.heightMm * 0.45 : d.heightMm * 0.62) + d.spacingMm, 0);
  const estPerimeter = glyphCount * d.heightMm * 2.9; // crude outline estimate
  return {
    app: 'OpenSign3D',
    version: 1,
    design: d,
    parts: [
      { name: 'Channel_Shell', role: 'hollow channel walls', thicknessMm: d.wallMm, depthMm: d.depthMm, color: d.colors.shell },
      { name: 'Back_Base', role: 'snap-fit back plate', thicknessMm: d.baseMm, color: d.colors.base },
      { name: 'Diffuser_Face', role: 'front diffuser, inset by tolerance', thicknessMm: d.faceMm, toleranceMm: d.toleranceMm, color: d.colors.face }
    ],
    estimates: estimateBom({ perimeterMm: estPerimeter, heightMm: d.heightMm, depthMm: d.depthMm, widthMm: estWidth }),
    exports: FORMATS.map(f => f.id),
    note: 'Estimates are planning-grade. Open the design in the OpenSign3D web app for exact geometry-derived figures.'
  };
}

function estimateBom({ perimeterMm = 0, volumeCm3 = null, heightMm = 0, depthMm = 0, widthMm = 0 } = {}) {
  const ledM = perimeterMm / 1000;
  const psuW = Math.ceil((ledM * 14.4 * 1.25) / 10) * 10;
  const out = { ledStripM: +ledM.toFixed(2), psuW, widthMm: Math.round(widthMm), heightMm, depthMm };
  if (volumeCm3 !== null && volumeCm3 !== undefined) out.filamentG = Math.round(volumeCm3 * 1.24);
  return out;
}

const TOOLS = [
  {
    name: 'generate_sign_design',
    description: 'Generate an OpenSign3D sign design JSON (parts, parameters, planning estimates) from text and fabrication options.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        heightMm: { type: 'number' }, depthMm: { type: 'number' },
        wallMm: { type: 'number' }, baseMm: { type: 'number' }, faceMm: { type: 'number' },
        toleranceMm: { type: 'number' }, spacingMm: { type: 'number' },
        target: { type: 'string', enum: ['printer', 'laser', 'hybrid'] }
      }
    },
    handler: args => generateDesign(args)
  },
  {
    name: 'estimate_bom',
    description: 'Estimate LED strip metres and 12V PSU wattage (and filament grams when a part volume in cm3 is supplied).',
    inputSchema: {
      type: 'object',
      properties: {
        perimeterMm: { type: 'number' }, volumeCm3: { type: 'number' },
        heightMm: { type: 'number' }, depthMm: { type: 'number' }, widthMm: { type: 'number' }
      }
    },
    handler: args => estimateBom(args)
  },
  {
    name: 'list_export_formats',
    description: 'List the export formats OpenSign3D supports, with colour/part capabilities and caveats.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => FORMATS
  }
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', line => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (method === 'initialize') {
    send({ jsonrpc: '2.0', id, result: {
      protocolVersion: (params && params.protocolVersion) || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'opensign3d', version: '0.1.0' }
    } });
  } else if (method === 'notifications/initialized') {
    // no response to notifications
  } else if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
  } else if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) } });
  } else if (method === 'tools/call') {
    const tool = TOOLS.find(t => t.name === (params && params.name));
    if (!tool) {
      send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Unknown tool: ' + (params && params.name) } });
      return;
    }
    try {
      const result = tool.handler((params && params.arguments) || {});
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } });
    } catch (err) {
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Error: ' + err.message }], isError: true } });
    }
  } else if (id !== undefined) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
  }
});
