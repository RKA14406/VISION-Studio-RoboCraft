import type { DepartmentTemplate, LoungeTemplate } from '../contracts/studio'

export const lounge: LoungeTemplate = {
  kind: 'lounge',
  seating: [{x:-1.44,z:.28,yaw:Math.PI*.36}, {x:1.31,z:-.14,yaw:-Math.PI*.27}],
  plants: [{at:[-2.47,0,-1.91],size:1.12,seed:3},{at:[2.40,0,-2.04],size:1.08,seed:5},{at:[-2.69,0,1.94],size:.78,seed:8}],
}
export const engineering: DepartmentTemplate = {
  id:'engineering', kind:'engineering', name:'Engineering', accent:'#78acff',
  description:'Workbench, server rack and live technical displays.', role:'Build engineer', robotName:'Pip',
  workstation:[0,0,.90], seat:[0,0,.20], workstationApproach:[-.66,0,-.27], rack:[1.92,-1.87],
  plants:[{at:[-2.11,0,-1.93],size:.84,seed:7},{at:[2.20,0,1.80],size:.62,seed:9}],
}
export const departments: DepartmentTemplate[] = [engineering, {
  id:'strategy', kind:'strategy', name:'Business & Strategy', accent:'#af86ec',
  description:'Meeting table, planning wall and strategy station.', role:'Strategy analyst', robotName:'Sage',
  workstation:[-.96,0,1.23], seat:[-.96,0,.53], workstationApproach:[-.30,0,.06], rack:[1.65,-1.36],
  plants:[{at:[-2.12,0,-1.85],size:.79,seed:6},{at:[2.22,0,1.62],size:.5,seed:11}],
}, {
  id:'marketing', kind:'marketing', name:'Growth & Marketing', accent:'#ed829a',
  description:'Campaign studio with swatches, creative equipment and a shot table.', role:'Campaign designer', robotName:'Pixel',
  workstation:[0,0,.92],seat:[0,0,.22],workstationApproach:[-.66,0,-.25],rack:[1.95,-1.65],
  plants:[{at:[-2.13,0,-1.61],size:.76,seed:13},{at:[2.12,0,1.75],size:.56,seed:8}],
}, {
  id:'support', kind:'support', name:'Customer Support', accent:'#78ca9b',
  description:'Curved service counter, headset and a queue display.', role:'Support specialist', robotName:'Lumi',
  workstation:[0,0,.91],seat:[0,0,.21],workstationApproach:[-.66,0,-.26],rack:[1.97,-1.09],
  plants:[{at:[-2.09,0,-1.54],size:.78,seed:2},{at:[2.06,0,1.76],size:.61,seed:5}],
}, {
  id:'finance', kind:'finance', name:'Finance', accent:'#e8b86b',
  description:'Ledger workstation, filing cabinets and forecasting displays.', role:'Finance analyst', robotName:'Tally',
  workstation:[0,0,.90],seat:[0,0,.20],workstationApproach:[-.66,0,-.27],rack:[1.83,-1.25],
  plants:[{at:[-2.04,0,-1.51],size:.82,seed:15},{at:[2.16,0,1.75],size:.5,seed:6}],
}, {
  id:'custom', kind:'custom', name:'Custom Department', accent:'#8ebdc3',
  description:'A flexible office with a drafting desk and lounge corner.', role:'Department specialist', robotName:'Mica',
  workstation:[.20,0,.90],seat:[.20,0,.20],workstationApproach:[-.46,0,-.27],rack:[1.77,-1.49],
  plants:[{at:[-2.13,0,-1.71],size:.79,seed:3},{at:[2.20,0,1.70],size:.64,seed:10}],
}]