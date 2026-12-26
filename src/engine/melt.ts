// Whatever hangs between the eye and the one it follows melts away: leaves over a pavement, a billboard one walks
// under. Pieces of GLSL for the fragment shader of a standard material (they need its vViewPosition).
const f = (n: number): string => n.toFixed(2);

/** How much is left of a leaf this near to the eye: its picture thins out. The one he follows is some 6 m away. */
export const THIN = 'smoothstep(4.20,7.40,length(vViewPosition))';

/** Something solid goes grain by grain: true for every grain nearer than `a` metres, for none from `b` metres on. */
export const gone = (a: number, b: number): string =>
  `(smoothstep(${f(a)},${f(b)},length(vViewPosition))<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))`;
export const melt = (a: number, b: number): string => `if(${gone(a, b)})discard;\n`;
