import crestEmblemImg from '../assets/images/aot_crest_emblem_1797594105825.jpg';
import forestArenaImg from '../assets/images/aot_forest_arena_1797594104426.jpg';
import nightWallArenaImg from '../assets/images/aot_night_wall_arena_1797594106320.jpg';
import shiganshinaArenaImg from '../assets/images/aot_shiganshina_arena_1797594103270.jpg';
import { ArenaConfig } from '../types/game';

export const CREST_EMBLEM_URL = crestEmblemImg;

export const ARENAS: ArenaConfig[] = [
  {
    id: 'shiganshina',
    name: 'Distrito Shiganshina',
    location: 'Muralla María · Ocaso',
    description:
      'Cancha sobre las almenas del muro exterior con brisa cálida y vapor ascendente del Titán Colosal.',
    imageUrl: shiganshinaArenaImg,
    windBase: 0,
    windLabel: 'Brisa calma',
    accentHex: '#D63A2F',
    titanName: 'Titán Colosal',
  },
  {
    id: 'forest',
    name: 'Bosque de Árboles Gigantes',
    location: 'Sector Central · Niebla',
    description:
      'Aro suspendido entre troncos colosales. Corrientes de viento cambiantes exigen precisión con el gancho.',
    imageUrl: forestArenaImg,
    windBase: -28,
    windLabel: 'Racha lateral',
    accentHex: '#2E7D5B',
    titanName: 'Titán Acorazado',
  },
  {
    id: 'night_wall',
    name: 'Muralla Sina Nocturna',
    location: 'Sector Interior · Tormenta',
    description:
      'Tormenta eléctrica sobre la muralla interior. Visibilidad dramática, viento intenso y defensa implacable.',
    imageUrl: nightWallArenaImg,
    windBase: 42,
    windLabel: 'Vendaval',
    accentHex: '#EAB308',
    titanName: 'Titán Mandíbula',
  },
];
