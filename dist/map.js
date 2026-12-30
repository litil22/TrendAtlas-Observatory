// Approximate country/area representative points for selecting configured feeds.
// These are NOT cities, boundaries, exact coordinates, or observations.
export const points={IN:[79,23],US:[-99,39],GB:[-2,54],DE:[10,51],JP:[138,37],AU:[134,-25],BR:[-52,-10],CA:[-106,58],SG:[104,1.4],AE:[54,24],ZA:[25,-29],MX:[-102,23],FR:[2,46],ES:[-4,40],IT:[12,42],NL:[5,53],TW:[121,24],HK:[114,22],ID:[119,-3],MY:[102,4],PH:[122,12],TH:[101,15],VN:[107,16],NZ:[172,-42],KE:[38,0.5],NG:[8,9],AR:[-64,-36],CL:[-71,-34],BE:[4,50.5],IE:[-8,53],RO:[25,46]};
export function project(lon,lat){return [(lon+180)/360*1000,(90-lat)/180*500]}
export function coverage(catalog,region='all',selected){return Object.entries(catalog).filter(([code,[,,r]])=>Object.hasOwn(points,code)&&(region==='all'||region===r)).map(([code,[name]])=>({code,name,selected:code===selected,xy:project(...points[code])}))}
