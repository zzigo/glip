/** Spanish names for the parameters of syNo's models; one without a translation keeps its English name. */
export const GROUPS: Record<string, string> = {bow: 'arco', hand: 'mano', rosin: 'resina', torsion: 'torsión', strings: 'cuerdas', head: 'parche', kettle: 'caldera', beater: 'baqueta', room: 'sala', 'string G': 'cuerda sol', 'string D': 'cuerda re', 'string A': 'cuerda la', 'string E': 'cuerda mi', body: 'caja', hammer: 'martillo', decay: 'caída', soundboard: 'tabla armónica', key: 'tecla', reed: 'caña', bore: 'tubo', bell: 'campana', player: 'quien toca'};
export const LABELS: Record<string, string> = {
	'bow weight': 'peso del arco', bite: 'mordida', 'distance to the bridge': 'distancia al puente', 'hair noise': 'ruido de cerdas', 'uneven force': 'fuerza irregular',
	'vibrato width': 'ancho del vibrato', 'vibrato rate': 'velocidad del vibrato', finger: 'dedo', 'plucking place': 'punto del pizzicato',
	'sticking friction': 'fricción adherida', 'sliding friction': 'fricción deslizante', 'fall of friction': 'caída de la fricción',
	'torsion speed': 'velocidad de torsión', 'torsion kept': 'torsión que vuelve', 'torsion impedance': 'impedancia de torsión',
	'air load': 'carga de aire', 'pitch glide': 'deslizamiento de altura', damping: 'apagado', kettle: 'caldera', hardness: 'dureza', weight: 'peso', 'height of the ear': 'altura del oído',
	bridge: 'puente', 'open string': 'cuerda al aire', 'open pitch': 'altura al aire', impedance: 'impedancia', 'loss of treble': 'pérdida de agudos',
	size: 'tamaño', resonance: 'resonancia', 'bridge hill': 'colina del puente', 'treble limit': 'límite de agudos',
	'hardest blow': 'golpe máximo', mass: 'masa', 'hardness of the felt': 'dureza del fieltro', 'hardening of the felt': 'endurecimiento del fieltro', 'loss in the felt': 'pérdida en el fieltro', width: 'ancho', 'striking place': 'punto de golpe',
	tension: 'tensión', length: 'largo', stiffness: 'rigidez', 'strings per key': 'cuerdas por tecla', detuning: 'desafinación',
	'decay time': 'tiempo de caída', 'loss above 4 kHz': 'pérdida sobre 4 kHz', 'first fall': 'primera caída', 'second sound': 'segundo sonido',
	'give of the bridge': 'cesión del puente', colour: 'color', 'thump of the key': 'golpe de la tecla',
	opening: 'abertura', 'closing pressure': 'presión de cierre', mouthpiece: 'boquilla', barrel: 'barrilete', 'speed of sound': 'velocidad del sonido', bell: 'campana', breath: 'aliento', 'breath noise': 'ruido del aliento', attack: 'ataque'
};
export const ABOUT: Record<string, string> = {
	weight: 'Fuerza del brazo, como parte de lo máximo que soporta la cuerda.', bite: 'Fuerza extra al comenzar un golpe de arco.', near: 'Dónde está el arco ordinario.', hair: 'Ruido de las cerdas que va directo al puente.', tremble: 'Cuánto sacude ese ruido la fuerza del arco.',
	finger: 'Lo que una cuerda pisada conserva en el dedo, en cada ida y vuelta.', pluckPlace: 'Fracción de la cuerda.', fall: 'Velocidad a la que la fricción cayó a la mitad.', twist: 'Respecto de la velocidad de las ondas comunes.', twistKeep: 'Lo que queda de una onda de torsión en cada extremo.',
	bridge: 'Lo que la cuerda conserva en el puente.', open: 'Lo que una cuerda al aire conserva en la cejilla.', size: 'Más grande resuena más grave.', ring: 'Cuánto dura la resonancia.', hill: 'Fuerza de los modos cerca de 2,5 kHz.',
	air: 'El aire que el parche mueve: acerca sus parciales a 2 : 3 : 4 : 5. En 0 es una membrana ideal.', glide: 'Cuánto se tensa el parche con un golpe fuerte, que empieza un poco alto.', damping: 'Un paño o una sordina sobre el parche.', kettle: 'Rigidez del aire encerrado: sube los modos que mueven todo el parche.', hardness: 'Respecto de la baqueta elegida.', mic: 'Cerca del parche se oyen las ondas cortas; lejos se pierden.',
	speed: 'Velocidad del martillo con la tecla más fuerte.', exponent: 'Cuánto se endurece el fieltro al apretarlo.', strike: 'Respecto del punto común, cerca de un octavo de la cuerda.', tension: 'A igual altura, una cuerda más tensa es más pesada.', length: 'A igual altura y tensión.',
	stiffness: 'Sube los parciales, hasta sonar a barra o campana.', strings: '0: como en un piano de cola, de una en el grave a tres en el agudo.', detune: 'Entre las cuerdas de una misma tecla.', prompt: 'Cuánto más rápido cae el sonido al principio.', second: 'Parte lenta que queda sonando.', mobility: 'Cuánto corre la tabla a los parciales de su lugar.', ripple: 'Qué tan desparejos son los modos de la tabla.'
};
