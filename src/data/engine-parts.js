const history = 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4206/ch4.htm';
const injectorStory = 'https://www.nasa.gov/history/solving-combustion-instability-and-saving-americas-first-trips-to-the-moon/';
const generatorStory = 'https://www.nasa.gov/technology/space-travel-tech/worlds-most-powerful-engine-blazes-path-for-space-launch-system-advanced-propulsion/';

export const parts = [
  {
    id: 'mount',
    name: 'Suporte articulado',
    description: 'Nos quatro motores externos do primeiro estágio, a articulação permitia inclinar o F-1 para orientar o Saturn V. O motor central permanecia fixo.',
    features: ['Apoio esférico no centro', 'Chapas de reforço nas laterais'],
    source: history
  },
  {
    id: 'pump',
    name: 'Turbobomba',
    description: 'Uma turbina acionava as bombas que levavam querosene e oxigênio líquido à câmara de combustão. A carcaça abrigava as peças giratórias desse conjunto.',
    features: ['Carcaça arredondada em espiral', 'Bordas aparafusadas nas conexões'],
    source: history
  },
  {
    id: 'generator',
    name: 'Gerador de gás',
    description: 'Esta pequena câmara produzia o gás que fazia girar a turbina. Assim, parte da energia dos propelentes mantinha as bombas em movimento.',
    features: ['Corpo cilíndrico compacto', 'Tubos curvos nas extremidades'],
    source: generatorStory
  },
  {
    id: 'lines',
    name: 'Dutos e válvulas',
    description: 'Os dutos conduziam os fluidos entre os conjuntos do motor. As válvulas abriam ou interrompiam essas passagens durante o funcionamento do F-1.',
    features: ['Tubos com curvas de diferentes raios', 'Junções com anéis e parafusos'],
    source: history
  },
  {
    id: 'injector',
    name: 'Placa injetora',
    description: 'Na entrada da câmara, a placa distribuía querosene e oxigênio líquido por numerosos orifícios. Ali, os jatos se encontravam e os propelentes começavam a se misturar.',
    features: ['Face circular com pequenas perfurações', 'Aro metálico ao redor do disco'],
    source: injectorStory
  },
  {
    id: 'chamber',
    name: 'Câmara de combustão',
    description: 'A queima dos propelentes gerava gases quentes dentro da câmara. Eles seguiam pela garganta, o trecho estreito que se distingue no perfil da peça.',
    features: ['Silhueta estreita na garganta', 'Nervuras ao longo da parede externa'],
    source: history
  },
  {
    id: 'manifold',
    name: 'Coletor de escape',
    description: 'Depois de acionar a turbina, o gás chegava a este coletor. O anel o distribuía ao redor da extensão do bocal, ajudando a proteger sua parede do jato quente.',
    features: ['Corpo em forma de anel', 'Duto curvo ligado à lateral'],
    source: history
  },
  {
    id: 'nozzle',
    name: 'Extensão do bocal',
    description: 'A seção final se alargava em forma de sino. Nesse espaço, os gases continuavam a se expandir e acelerar antes de deixar o motor.',
    features: ['Grande abertura na extremidade inferior', 'Faixas que contornam a campânula'],
    source: history
  }
];

const saturnSource = 'https://www.nasa.gov/learning-resources/for-kids-and-students/what-was-the-saturn-v/';
export const vehicleParts = [
  {id:'sic',name:'Primeiro estágio · S-IC',description:'Os cinco motores F-1 na base do primeiro estágio erguiam o Saturn V da plataforma. Cada uma das cinco campânulas corresponde a um motor.',features:['Cinco bocais','Aletas na base'],source:saturnSource},
  {id:'sii',name:'Segundo estágio · S-II',description:'Depois da separação do primeiro estágio, cinco motores J-2 continuavam a aceleração. A junção entre os estágios fica visível na vista explodida.',features:['Conjunto de motores','Junção entre estágios'],source:saturnSource},
  {id:'sivb',name:'Terceiro estágio · S-IVB',description:'O terceiro estágio usava um único motor J-2. Na Apollo 11 ele foi acionado novamente após a entrada em órbita, levando a tripulação a caminho da Lua.',features:['Bocal central','Corpo de menor diâmetro'],source:saturnSource},
  {id:'apollo',name:'Conjunto Apollo',description:'Sobre os estágios do lançador ficavam os módulos da missão. A forma cônica do módulo de comando marca a posição da cabine da tripulação.',features:['Módulo de comando','Adaptador cônico'],source:'https://www.nasa.gov/mission/apollo-11/'},
  {id:'escape',name:'Torre de escape',description:'A estrutura estreita no topo ficava ligada ao módulo de comando. Sua função era afastar a cápsula do lançador em uma emergência no início do voo.',features:['Estrutura treliçada','Extremidade superior'],source:'https://www.nasa.gov/mission/apollo-11/'}
];
