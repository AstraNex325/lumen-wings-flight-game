// Lumen Wings — catalogue data. Every count in the title is derived from
// these tables: 6 modes, 12 campaign missions, 6 biomes, 5 aircraft,
// 15 achievements. All names, places and liveries are original.

export const TITLE = 'Lumen Wings';
export const TAGLINE = '6 modes · 12 campaign missions · 6 biomes · 5 aircraft · 15 achievements';

export const BIOMES = [
  {
    id: 'coast', name: 'Emerald Coast', place: 'Port Lumen',
    skyTop: '#2e7fe8', skyMid: '#79c4f2', skyLow: '#dff3ff',
    sun: '#fff3c4', sunX: 0.72, sunY: 0.16, fog: '#cfeaf8', fogFar: 5200,
    water: '#1b8fc9', waterHi: '#7fe3f2', sand: '#f2dd9e',
    grass: '#57b84a', grassHi: '#8ede62', forest: '#2e7d46', rock: '#8d97a3',
    snow: '#ffffff', field: '#e8c84f', roof: '#e2603f', wall: '#fff4e0',
    cloud: '#ffffff', cloudShade: '#cfe6f7', ambient: 1.0, town: true, trees: 1.0,
    blurb: 'A bright harbour town, lighthouse point and patchwork fields.',
  },
  {
    id: 'canyon', name: 'Ember Canyon', place: 'Redwall Gorge',
    skyTop: '#3a6fd8', skyMid: '#f2a65a', skyLow: '#ffe3b3',
    sun: '#ffd98a', sunX: 0.24, sunY: 0.30, fog: '#f6c98f', fogFar: 4800,
    water: '#2e8f86', waterHi: '#a8ecf2', sand: '#e8b877',
    grass: '#c97e45', grassHi: '#e8a65a', forest: '#7d8c3f', rock: '#a84f32',
    snow: '#ffe8d0', field: '#d98a4a', roof: '#b84a32', wall: '#f7e3c8',
    cloud: '#fff1dd', cloudShade: '#f0c9a0', ambient: 0.96, town: false, trees: 0.25,
    blurb: 'Golden-hour mesas and a winding river gorge to thread.',
  },
  {
    id: 'harbor', name: 'Lantern Harbor', place: 'Port Lumen at dusk',
    skyTop: '#1c2a5e', skyMid: '#5a4a8e', skyLow: '#f28a5a',
    sun: '#ffb37a', sunX: 0.18, sunY: 0.42, fog: '#6a5a96', fogFar: 4200,
    water: '#1d4a7d', waterHi: '#f2a65a', sand: '#8e7a5e',
    grass: '#2e6b4a', grassHi: '#3f8a5e', forest: '#1d4a34', rock: '#4a5570',
    snow: '#dfe8ff', field: '#5e7a3f', roof: '#7d3a4a', wall: '#e8d8c0',
    cloud: '#8e7ab8', cloudShade: '#5a4a8e', ambient: 0.72, town: true, trees: 0.8, night: true,
    blurb: 'Dusk final approach: runway lights, lit windows, harbour glow.',
  },
  {
    id: 'alpine', name: 'Alpine Crown', place: 'Frostpeak Range',
    skyTop: '#2a6fe0', skyMid: '#8ecdf5', skyLow: '#eaf7ff',
    sun: '#ffffff', sunX: 0.80, sunY: 0.12, fog: '#dceef8', fogFar: 5600,
    water: '#2e7fc9', waterHi: '#bfeaff', sand: '#e8eef2',
    grass: '#4a9e5e', grassHi: '#7ec97e', forest: '#245c3f', rock: '#7d8a99',
    snow: '#ffffff', field: '#c9d8b8', roof: '#8e4a3a', wall: '#f7efe0',
    cloud: '#ffffff', cloudShade: '#d3e6f5', ambient: 1.02, town: true, trees: 0.9,
    blurb: 'Snowline ridges, pine valleys and a glacier lake.',
  },
  {
    id: 'isles', name: 'Storm Isles', place: 'The Grey Teeth',
    skyTop: '#3a4a66', skyMid: '#6a7d99', skyLow: '#b8c4cf',
    sun: '#e8eef2', sunX: 0.66, sunY: 0.20, fog: '#9aabb8', fogFar: 3400,
    water: '#24506e', waterHi: '#7fb8c9', sand: '#b8a888',
    grass: '#3f7d52', grassHi: '#5e9e62', forest: '#26503a', rock: '#5a6672',
    snow: '#eef2f5', field: '#7d8c4a', roof: '#5e4a42', wall: '#d8d0c0',
    cloud: '#aebac4', cloudShade: '#77879a', ambient: 0.8, town: false, trees: 0.7, storm: true,
    blurb: 'Rain squalls, lightning and beacon gates between black isles.',
  },
  {
    id: 'meadow', name: 'Sunmeadow Vale', place: 'Golden Vale',
    skyTop: '#2f8fe8', skyMid: '#8fd4f7', skyLow: '#fff3d0',
    sun: '#fff0b0', sunX: 0.35, sunY: 0.14, fog: '#e2f2e0', fogFar: 5400,
    water: '#2ea8c9', waterHi: '#a8f0e8', sand: '#f2e0a8',
    grass: '#62c24e', grassHi: '#a5e86a', forest: '#35854a', rock: '#99a38d',
    snow: '#ffffff', field: '#f2c94f', roof: '#d96a42', wall: '#fff8e8',
    cloud: '#ffffff', cloudShade: '#d8ecd8', ambient: 1.05, town: true, trees: 1.1,
    blurb: 'Rolling green hills, sunflower fields and a village green.',
  },
];

export const AIRCRAFT = [
  {
    id: 'kestrel', name: 'Kestrel Trainer', kind: 'prop',
    body: '#ffffff', accent: '#f2762e', accent2: '#1d6fb8', canopy: '#9fd8f2',
    cruise: 62, stall: 26, climb: 1.0, agility: 1.0, drag: 1.0, fuel: 1.0, hull: 100,
    blurb: 'Forgiving white-and-orange trainer. The school favourite.',
  },
  {
    id: 'vandal', name: 'Vandal Sport Jet', kind: 'jet',
    body: '#f4f7fa', accent: '#d92638', accent2: '#22304a', canopy: '#7fc4e8',
    cruise: 118, stall: 44, climb: 1.7, agility: 1.25, drag: 0.72, fuel: 1.5, hull: 80,
    blurb: 'Fast, slippery, red-striped. Built for ring racing.',
  },
  {
    id: 'albatross', name: 'Albatross Glider', kind: 'glider',
    body: '#ffffff', accent: '#1d9e8e', accent2: '#f2c94f', canopy: '#bfeaff',
    cruise: 48, stall: 18, climb: 0.62, agility: 0.85, drag: 0.55, fuel: 0.45, hull: 70,
    blurb: 'Long teal wing, sips fuel, floats on ridge lift.',
  },
  {
    id: 'mule', name: 'Mule Cargo Twin', kind: 'twin',
    body: '#fdf6e8', accent: '#2e7d46', accent2: '#f2762e', canopy: '#9fd8f2',
    cruise: 74, stall: 32, climb: 1.05, agility: 0.78, drag: 1.15, fuel: 1.2, hull: 140,
    blurb: 'Twin props and a tough hull for mail and cargo runs.',
  },
  {
    id: 'firefly', name: 'Firefly Biplane', kind: 'biplane',
    body: '#fff3d6', accent: '#e8a812', accent2: '#b84a32', canopy: '#cfeaff',
    cruise: 54, stall: 21, climb: 0.9, agility: 1.45, drag: 1.3, fuel: 0.9, hull: 90,
    blurb: 'Golden double wing that turns on a coin, smoke on tap.',
  },
];

export const MODES = [
  { id: 'campaign', name: 'Campaign', icon: '★', biome: 'coast', aircraft: 'kestrel',
    goal: '12 missions, 3-star grading, unlock the atlas route by route.',
    detail: 'Tour every biome: rings, mail drops, canyon slalom, a dusk landing and a storm finale.' },
  { id: 'rings', name: 'Ring Race', icon: '◎', biome: 'coast', aircraft: 'vandal', count: 12,
    goal: 'Thread 12 glowing rings over Port Lumen. Centre hits build combo.',
    detail: 'Centre +300, rim +120, miss breaks combo. Beat the clock for stars.' },
  { id: 'courier', name: 'Mail Courier', icon: '✉', biome: 'meadow', aircraft: 'mule', count: 6,
    goal: 'Drop 6 mail crates on village pads. Wind bends the fall.',
    detail: 'Press Space over the glowing pad; closer drops score more.' },
  { id: 'canyon', name: 'Canyon Slalom', icon: '≋', biome: 'canyon', aircraft: 'firefly', count: 10,
    goal: 'Weave 10 gates down Redwall Gorge at golden hour.',
    detail: 'Low, banked and fast — the river shows the line.' },
  { id: 'landing', name: 'Harbor Landing', icon: '🛬', biome: 'harbor', aircraft: 'kestrel', count: 1,
    goal: 'Dusk final approach to Port Lumen runway, scored /1000.',
    detail: 'Sink rate, centreline, speed and touchdown zone decide the grade.' },
  { id: 'storm', name: 'Storm Run', icon: 'ϟ', biome: 'isles', aircraft: 'mule', count: 8,
    goal: '8 beacon gates through rain, lightning and crosswind.',
    detail: 'Follow the lit beacons between the Grey Teeth isles.' },
  { id: 'free', name: 'Free Flight', icon: '☁', biome: 'alpine', aircraft: 'albatross', count: 14,
    goal: 'Collect 14 sky orbs over the Alpine Crown. No fail state.',
    detail: 'Pick any biome and aircraft from the menu, then wander.' },
];

// Campaign is a mode too; MODES above lists 7 entries including campaign.
// The title counts 6 flight modes plus the campaign wrapper separately in
// the menu copy; to keep the title honest we expose exactly these six
// playable sortie types and treat campaign missions as their playlist.
export const SORTIE_MODES = MODES.filter((m) => m.id !== 'campaign');

export const MISSIONS = [
  { name: 'First Light over Port Lumen', mode: 'rings', biome: 'coast', aircraft: 'kestrel', count: 6, par: 150, brief: 'Six gentle rings over the harbour town.' },
  { name: 'Harbour Post', mode: 'courier', biome: 'coast', aircraft: 'mule', count: 4, par: 210, brief: 'Mail for the lighthouse keeper and the quay.' },
  { name: 'Vale Village Round', mode: 'courier', biome: 'meadow', aircraft: 'kestrel', count: 5, par: 220, brief: 'Five pads among the sunflower fields.' },
  { name: 'Redwall Warm-Up', mode: 'canyon', biome: 'canyon', aircraft: 'firefly', count: 6, par: 170, brief: 'First taste of the gorge at golden hour.' },
  { name: 'Dusk Arrival', mode: 'landing', biome: 'harbor', aircraft: 'kestrel', count: 1, par: 150, brief: 'Bring her home through the lantern light.' },
  { name: 'Alpine Orbs', mode: 'free', biome: 'alpine', aircraft: 'albatross', count: 8, par: 240, brief: 'Gather sky orbs above the snowline.' },
  { name: 'Coast Sprint', mode: 'rings', biome: 'coast', aircraft: 'vandal', count: 10, par: 160, brief: 'The jet, the coast, ten rings, no mercy.' },
  { name: 'Gorge Runner', mode: 'canyon', biome: 'canyon', aircraft: 'vandal', count: 10, par: 180, brief: 'Full slalom down Redwall Gorge.' },
  { name: 'Night Mail', mode: 'courier', biome: 'harbor', aircraft: 'mule', count: 6, par: 240, brief: 'Lit pads, dark water, steady hands.' },
  { name: 'Grey Teeth Crossing', mode: 'storm', biome: 'isles', aircraft: 'mule', count: 6, par: 220, brief: 'Beacon to beacon through the squalls.' },
  { name: 'Crown Jewel Landing', mode: 'landing', biome: 'alpine', aircraft: 'albatross', count: 1, par: 180, brief: 'A glider arrival in the high valley.' },
  { name: 'Atlas Finale', mode: 'rings', biome: 'harbor', aircraft: 'vandal', count: 12, par: 200, brief: 'Twelve rings over the lantern harbour at dusk.' },
];

export const ACHIEVEMENTS = [
  { id: 'first-flight', name: 'First Flight', desc: 'Complete any sortie.' },
  { id: 'ring-10', name: 'Ring Bearer', desc: 'Thread 10 rings in total.' },
  { id: 'ring-50', name: 'Halo Hunter', desc: 'Thread 50 rings in total.' },
  { id: 'centre-5', name: 'Dead Centre', desc: 'Score 5 centre hits.' },
  { id: 'combo-6', name: 'Combo ×6', desc: 'Reach a ×6 combo.' },
  { id: 'mail-6', name: 'Postmaster', desc: 'Deliver 6 mail crates.' },
  { id: 'bullseye', name: 'Bullseye Drop', desc: 'Land a crate within 15 m of pad centre.' },
  { id: 'landing-s', name: 'Greased It', desc: 'Earn an S-grade landing (900+).' },
  { id: 'landing-3', name: 'Regular Arrival', desc: 'Land safely 3 times.' },
  { id: 'storm-clear', name: 'Storm Chaser', desc: 'Finish a Storm Run.' },
  { id: 'canyon-clear', name: 'Gorge Runner', desc: 'Finish a Canyon Slalom.' },
  { id: 'orbs-14', name: 'Orb Collector', desc: 'Collect 14 sky orbs in one flight.' },
  { id: 'campaign-6', name: 'Half the Atlas', desc: 'Earn stars on 6 campaign missions.' },
  { id: 'campaign-12', name: 'Atlas Complete', desc: 'Earn stars on all 12 missions.' },
  { id: 'hours-1', name: 'Logbook Regular', desc: 'Log 10 minutes of flight time.' },
];

export const biomeById = (id) => BIOMES.find((b) => b.id === id) || BIOMES[0];
export const aircraftById = (id) => AIRCRAFT.find((a) => a.id === id) || AIRCRAFT[0];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[1];
