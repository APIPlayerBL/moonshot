// Original landscape and creature brief: fictional names and procedural art for MOONSHOT.
// No scene, mesh, network request, or random source is constructed in this catalog.
const fixed=items=>Object.freeze(items);
const host=(id,label,spectrum,palette,signature)=>({id,label,spectrum,palette,signature});
const world=(slug,label,relief,landmark,weather,traits,palette,life,district,atmospheric=false,ring=0)=>(
  {slug,label,relief,landmark,weather,traits,palette,life,district,atmospheric,ring}
);
const hosts=[
  host('sivara','Сивара','медный карлик',[0xe97343,0xffd18c,0xaf526e],0),
  host('nairi','Найри','аквамариновое светило',[0x6ab8c7,0xc0fff0,0x597fc5],1),
  host('torven','Торвен','бордовая звезда',[0xc54c54,0xffaa78,0x85486f],2),
  host('eolun','Эолун','жемчужное светило',[0x879eca,0xe3edff,0x8981c8],3),
  host('mavira','Мавира','розово-золотой карлик',[0xdb778b,0xffdcb8,0x965696],4),
  host('kairon','Кайрон','янтарная звезда',[0xd7963a,0xffe6a3,0xba5949],5),
  host('valn','Вальн','инейное светило',[0x568dd1,0xd3f0ff,0x5266be],6),
  host('orveta','Орвета','зелёно-кремовое светило',[0x88aa60,0xe0f3ae,0x4c9c87],7),
  host('rimeya','Римея','фиолетовый карлик',[0x785eaa,0xe5baf5,0xa574d6],8),
  host('taless','Талесс','светило слоновой кости',[0xc79979,0xffeed3,0x987ba5],9),
];
// The five palette colors are molded floor, groove, bevel, lower sky, and zenith.
// Traits are rotation in radians, relief reach, and rhythm; landmark families are physical.
const worlds=[
  [
    world('karnas','Карнас','rift','comb','cinder',[.37,1.08,1.10],[0x9d553e,0x492c42,0xe29964,0x865067,0x252044],[['Кремень-ползун','crawler'],['Карнасская углелапа','hound']],'Расколотые медные балки и гребни угольных игл'),
    world('vestra','Вестра','salt','fan','pearl',[-.42,.84,.83],[0xb9ad91,0x6a6777,0xf5dfb2,0x7897ad,0x293f68],[['Соляной щитник','carapace'],['Вестрийский шелкокрыл','wing']],'Соляная чаша, веер ступеней и перламутровое зарево'),
    world('olkar','Олкар','fold','gate','twilight',[.62,1.28,.94],[0x696171,0x363346,0xc096a0,0x7d627f,0x241d3f],[['Складчатый сторож','stalker'],['Олкарская спираль','snail']],'Перекошенные пласты и ломаные двухъярусные ворота'),
    world('mirrel','Миррель','dune','arch','sundog',[-.21,.95,1.46],[0xbc8954,0x7e4f44,0xeac690,0xbe7d63,0x593a60],[['Дюнная искра','hopper'],['Песчаный усатик','crab']],'Косые барханы под открытой двойной аркой'),
    world('sharna','Шарна','crater','split','comet',[.18,1.17,.73],[0x66556e,0x352a4b,0xc18068,0x5e6f9a,0x18294c],[['Шарнский жук-щит','carapace'],['Огнехвостая лента','ribbon']],'Сдвоенный кратер и расходящиеся шипы выброса',false,1.47),
  ],[
    world('nera','Нера','delta','fork','drift',[.29,.87,1.20],[0x456b74,0x29364f,0x86b0a7,0x4c809b,0x182e53],[['Иловый бродяга','crab'],['Нерская мягкоспинка','snail']],'Разветвлённые протоки, низкие набережные и бирюзовый туман'),
    world('aqual','Акваль','shelf','stacks','aurora',[-.49,1.14,.90],[0x5d8791,0x37536e,0xc2ded4,0x64a6ac,0x254461],[['Аквальская выдра','hound'],['Серебряное крыло','wing']],'Три уровня береговых полок и высокие стекловатые слои'),
    world('selun','Селун','jet','islands','pearl',[.42,1.19,1.27],[0x6799ab,0x415e87,0x9edbc8,0x75b8bd,0x304b75],[['Селунский облакоскат','manta'],['Желе северной струи','jelly']],'Перфорированные облачные острова над холодным воздушным потоком',true),
    world('tavri','Таври','basin','colonnade','ring',[.08,1.04,.85],[0x627b76,0x2d464f,0xb7bd8c,0x67909f,0x283855],[['Таврийский кругляш','puffer'],['Камышовый дозорник','stalker']],'Вогнутая тёмная котловина и аркада из наклонённых столбов',false,1.61),
    world('iles','Илес','braid','reef','rain',[-.37,1.11,1.38],[0x467c79,0x2b4651,0xc0c996,0x468f94,0x202c59],[['Илесский гребнерог','crawler'],['Рифовая ленточница','ribbon']],'Ветки каменных рифов вокруг заплетённого мелководья'),
  ],[
    world('bruk','Брук','ridge','spires','cinder',[.55,1.38,.79],[0x81586a,0x3f3347,0xc8978c,0x8c4e65,0x321f3a],[['Брукский скальник','carapace'],['Бордовый топотун','hopper']],'Красно-серые гряды и широкие увенчанные шпили'),
    world('raunan','Раунан','step','terrace','sundog',[-.53,1.08,1.01],[0x9e7660,0x574055,0xe2ad83,0x986274,0x422a57],[['Раунанский плитопёс','hound'],['Козырьковый слизень','snail']],'Пологие плитные террасы и длинные козырьки'),
    world('kelmor','Кельмор','crater','arch','night',[.16,1.31,1.08],[0x705063,0x3b293e,0xb99482,0x784c78,0x231832],[['Кельморская полумоль','wing'],['Краб чаши','crab']],'Глубокая круглая чаша с торцевой каменной аркой'),
    world('ivar','Ивар','gyre','wake','storm',[-.15,1.10,.88],[0xa96d82,0x70495c,0xe9a7a4,0xa36e90,0x4d2b63],[['Иварская вихревая лента','ribbon'],['Грозовой поплавок','puffer']],'Разорванные бордовые вихревые пласты, прозрачные слоистые хвосты',true),
    world('terrak','Террак','rift','fork','twilight',[.78,1.20,1.30],[0x7c5458,0x4f3542,0xc88072,0x825a77,0x372540],[['Терракский рыскарь','stalker'],['Разломный копатель','crawler']],'Два неравных рукава разлома и развилка каменных пластин'),
  ],[
    world('sila','Сила','ripple','islands','drift',[.14,1.06,1.31],[0x8395ad,0x4e6289,0xc7d2df,0x829cbb,0x424e7d],[['Силийский маховик','manta'],['Стеклянный клубок','jelly']],'Серебристый разорванный настил и вислые ленты ветра',true),
    world('moeri','Моэри','bowls','crown','aurora',[-.37,1.14,.77],[0x7d88a3,0x49455f,0xb5cddd,0x7892bd,0x353a6a],[['Моэрийский панцирёк','carapace'],['Жемчужная прыгалка','hopper']],'Разновысокие чаши и разрезанный коронный вал'),
    world('kevan','Кеван','fold','bridge','pearl',[.64,.89,1.18],[0x75889d,0x45495f,0xd5cfdf,0x6f91b6,0x3d4168],[['Кеванская ножка','stalker'],['Мостовой вредник','crawler']],'Сложенные пластинки и низкий реставрированный мостик'),
    world('riss','Рисс','jet','sails','ring',[-.55,1.24,.91],[0x7794b0,0x4f5c80,0xc9d2ee,0x697ab2,0x423e73],[['Жемчужный парусник','wing'],['Рисская скользушка','ribbon']],'Парящие зубчатые паруса на косых слоях жемчужного ветра',true,1.59),
    world('telun','Телун','saddle','split','night',[.33,1.26,.68],[0x646e95,0x3c4269,0x99a9d8,0x6577a3,0x22234d],[['Телунский лунный краб','crab'],['Седловой пухляк','puffer']],'Воронёное седло под двумя разделёнными горными шпорами'),
  ],[
    world('brina','Брина','dune','terrace','twilight',[-.24,.94,1.4],[0xaa7a87,0x5b455b,0xe2afaf,0xb381a4,0x583f66],[['Бринская розолапа','hound'],['Барханный скакунец','hopper']],'Розовые дюны под толстым ребристым плато'),
    world('erisa','Эриса','groove','comb','rain',[.73,.86,1.16],[0x95707d,0x654453,0xd6ac91,0x9c77a2,0x442f55],[['Эрисский тростниковик','stalker'],['Шёлковый ползунок','crawler']],'Параллельные борозды и вытянутый костяной гребень'),
    world('melko','Мелко','salt','reef','sundog',[-.59,.77,.92],[0xb39284,0x7b5d71,0xe6c6ab,0xb6868d,0x633f5f],[['Мягкий солекраб','crab'],['Мелковская ракушка','snail']],'Тонкие розовые корки поверх зубчатого древнего рифа'),
    world('saran','Саран','gyre','sails','aurora',[.34,1.18,1.02],[0xa184a2,0x675577,0xcab5cb,0xa37eaa,0x5b4175],[['Саранская веерная медуза','jelly'],['Розовый воздушный скат','manta']],'Розово-сиреневые воздушные вихри с редкими пластинами-парусами',true),
    world('viola','Виола','delta','gate','comet',[.20,1.05,1.34],[0x8c6b85,0x533d60,0xc0a1c6,0x92779e,0x50335b],[['Виолийская росомоль','wing'],['Цветной сторожок','puffer']],'Сиреневая дельта под швами высоких парных ворот',false,1.48),
  ],[
    world('draal','Драаль','crater','crown','cinder',[.41,1.34,1.22],[0x8f6957,0x4c3b4a,0xc49b76,0x8e6274,0x332640],[['Драальская бронеспинка','carapace'],['Краевая углегрива','hound']],'Глубокий изъеденный кратер, зубчатые тёмные кромки'),
    world('vena','Вена','dune','sails','sundog',[-.68,1.07,.95],[0xb88e52,0x805642,0xedd08a,0xb87e61,0x594054],[['Венийский ночной мотылёк','wing'],['Золотая подпрыгушка','hopper']],'Два встречных направления дюн с округлыми песчаными парусами'),
    world('chert','Черт','ridge','stacks','night',[.11,1.42,.67],[0x756953,0x443d44,0xb5a179,0x7f6a70,0x333045],[['Башенный кромочник','crawler'],['Чертский краб-альпинист','crab']],'Глыбистая горная складка с раздвинутыми башнями'),
    world('aroks','Арокс','basin','bridge','storm',[.66,1.09,1.42],[0x9d754e,0x644d42,0xcda869,0xac7b60,0x4f415b],[['Арокская бобролапа','hound'],['Болотный мастеровик','snail']],'Плоская впадина со ступенчатым арочным мостом'),
    world('kaeli','Каэли','ripple','wake','ring',[-.31,1.23,.86],[0xa78968,0x6f584e,0xe7c991,0xa58479,0x564465],[['Каэлийский янтароскат','manta'],['Живой световод','ribbon']],'Кремовые волновые аэрослои и перерывистая шлейфовая дуга',true,1.62),
  ],[
    world('skeld','Скельд','rift','spires','aurora',[-.47,1.34,1.09],[0x6f9db0,0x3f5b87,0xb5dce2,0x729fc7,0x252e65],[['Скельдский ледожук','crawler'],['Зазубренный зиморог','stalker']],'Ледяное ущелье с редкими высокими клиньями'),
    world('nohra','Нора','bowls','fan','pearl',[.62,.93,.84],[0x8097aa,0x455b7a,0xadcfdf,0x87a9c5,0x38477d],[['Норский снегопух','puffer'],['Веерная скользушка','snail']],'Мелкие ледяные чаши и инейный веер полок'),
    world('valkir','Валькир','fold','arch','twilight',[-.21,1.21,1.34],[0x59769c,0x38466a,0xa0bfe0,0x6683b0,0x354375],[['Валькирская синяя искра','hopper'],['Крыло схваченного ветра','wing']],'Косые голубые складки и вмерзшая низкая арка'),
    world('ferra','Ферра','shelf','colonnade','rain',[.27,1.26,.75],[0x68869c,0x435673,0xaacbcc,0x739bb9,0x30466e],[['Феррский чешуекраб','crab'],['Шестижильная броня','carapace']],'Краевые льдины на полках под гладкой высокой колоннадой',false,1.53),
    world('krion','Крион','jet','islands','storm',[-.72,1.17,1.14],[0x718fb5,0x425584,0xb6d2e8,0x6a8ace,0x2e4081],[['Туманная медуза Криона','jelly'],['Крионский шлейфовик','ribbon']],'Ярусная холодная воздушная струя с рассыпанными облачными островами',true),
  ],[
    world('olen','Олен','delta','terrace','drift',[.25,.98,.85],[0x7c9069,0x405950,0xb9c99c,0x859c89,0x354c56],[['Олений околопёс','hound'],['Речной раковинник','snail']],'Зелёные ветви долины и слоистая высокая насыпь'),
    world('meral','Мераль','saddle','fork','sundog',[-.57,1.16,1.18],[0x8d9a6f,0x526657,0xc2c99e,0x8da19a,0x4e6376],[['Меральский ярусник','stalker'],['Полевой перепрыг','hopper']],'Широкое травяное седло и расщеплённые травертиновые ребра'),
    world('astra','Астра','bowls','reef','comet',[.71,.89,1.30],[0x627e73,0x35564f,0x9ebd9c,0x7b9b9d,0x3a5369],[['Астрийский рифокрыл','wing'],['Пещерный зеленолаз','crawler']],'Кольца влажных чаш и кустистый бирюзовый риф',false,1.49),
    world('duven','Дувен','braid','gate','aurora',[-.36,1.11,.97],[0x588679,0x3e5b61,0xa3bc9c,0x719f9d,0x314f6b],[['Дувенский береговик','crab'],['Камышовый щитень','carapace']],'Сетчатая местность под кривыми тростниковыми воротами'),
    world('firno','Фирно','gyre','sails','pearl',[.13,1.23,.72],[0x769a8c,0x536e76,0xc1d4b7,0x8aaca7,0x4a6179],[['Фирнийский мятный скат','manta'],['Листовой воздушный шар','puffer']],'Зеленоватые облачные полосы с полупрозрачными парусами',true),
  ],[
    world('neris','Нерис','crater','comb','night',[-.39,1.29,.81],[0x7f759d,0x4b426f,0xb4a4c6,0x796da5,0x3d345e],[['Нерисская фиаломоль','wing'],['Иглистый уступник','crawler']],'Тёмные впадины с частоколом фиолетовых осколков'),
    world('ishta','Ишта','groove','split','storm',[.58,1.18,1.42],[0x7e6790,0x49365f,0xb797c1,0x8e70a1,0x422e62],[['Иштийский тропарь','stalker'],['Разломный пузырник','puffer']],'Косые пробоины и разъехавшиеся большие клинья'),
    world('beryl','Берилл','salt','colonnade','ring',[.09,.85,1.13],[0x8a80a8,0x5b4b7c,0xc7acd1,0x9b8cbf,0x534378],[['Берилловый панцирник','carapace'],['Фиалковый спиралеход','snail']],'Светлая кристаллизованная чаша и тонкая вытянутая колоннада',false,1.64),
    world('korma','Корма','shelf','bridge','twilight',[-.69,1.24,1.00],[0x777799,0x4e4c78,0xb3a8c8,0x7b7daa,0x3d3b70],[['Кормский каменный бегун','hound'],['Мостовой скакунец','hopper']],'Три асимметричных каменных уступа и фиолетовый выносной мост'),
    world('liora','Лиора','ripple','wake','drift',[.39,1.28,.92],[0x907aa9,0x614d8b,0xc7a8d1,0x9b87bf,0x51417b],[['Лиорийская светомедуза','jelly'],['Мерцающая зверолента','ribbon']],'Разорванные фиалковые воздушные ленты и слабый призрачный след',true),
  ],[
    world('vyr','Выр','ridge','gate','sundog',[-.51,1.40,.76],[0x998e81,0x5d5267,0xcebba8,0x9b8b9b,0x54516d],[['Вырский седогрив','hound'],['Гребневой вязальщик','stalker']],'Светлые ребристые холмы за тяжёлыми ступенчатыми воротами'),
    world('tesra','Тесра','rift','crown','comet',[.61,1.08,1.26],[0xa28680,0x644b63,0xd4b5a5,0xa285a2,0x4e435f],[['Тесрийский поясок','ribbon'],['Барельефный щитень','carapace']],'Пастельный разлом с короной ложбин и массивных блоков'),
    world('damen','Дамен','basin','stacks','rain',[-.18,.99,1.43],[0x8f868d,0x5b5269,0xc7b5bb,0x9994ad,0x535575],[['Даменский осадочный краб','crab'],['Чашечный прыгун','hopper']],'Кремовая осадочная котловина с башнями слоистого известняка'),
    world('olvia','Ольвия','braid','fan','pearl',[.45,.88,.94],[0xaba197,0x707080,0xdfd5c3,0xa8a7b3,0x606178],[['Ольвийская серьгокрылка','wing'],['Светлый уступник','snail']],'Сплетённые террасы светлого мела и разноуровневый веер складок',false,1.55),
    world('senat','Сенат','jet','reef','ring',[-.35,1.25,1.20],[0xa19bb0,0x6a657f,0xd9cdda,0xaaa1bb,0x5f597e],[['Сенатский тихоскат','manta'],['Облачная жемчужница','jelly']],'Прозрачные ярусы жемчужных струй и рассеянные ячеистые облачные рифы',true,1.64),
  ],
];
const contrast=[
  fixed([0xf5d5a5,0x9eefdf,0x263542]),fixed([0xdb8d7b,0xffe4c7,0x273c56]),
  fixed([0xa5d6e5,0xf5ca80,0x293654]),fixed([0xe5b488,0xa1d1b3,0x324855]),
  fixed([0xccb6e2,0xf4dd9e,0x353452]),fixed([0xb4cf88,0xe9e9a1,0x4b3159]),
];
const systemList=[],starRecords={},zoneRecords={},speciesRecords={};
const azimuths=[-.72,-.44,-.17,.37,.67];
for(const [row,entry] of hosts.entries()){
  const {id,label,spectrum,palette,signature}=entry;
  const starId='star-'+id;
  const direction=Object.freeze({yaw:azimuths[row%5],pitch:row<5?.29:.395});
  const star=Object.freeze({id:starId,label,systemId:id,spectrum,direction,palette:fixed(palette),signature});
  starRecords[starId]=star;
  const planetIds=[];
  for(const [column,descriptor] of worlds[row].entries()){
    const ordinal=row*5+column;
    const {slug,label,relief,landmark,weather,traits,palette,life,district,atmospheric,ring}=descriptor;
    const zone='exo-'+id+'-'+slug;
    const fauna=fixed(life.map(([name,rig],index)=>{
      const speciesId=zone+(index===0?'-a':'-b');
      const species=Object.freeze({id:speciesId,label:name,zone,rig,palette:contrast[(ordinal+index*3)%contrast.length]});
      speciesRecords[speciesId]=species;return species;
    }));
    const [turn,reach,rhythm]=traits;
    zoneRecords[zone]=Object.freeze({id:zone,label,systemId:id,starId,ordinal,atmospheric,district,ring,
      species:fixed(fauna.map(item=>item.id)),fauna,palette:fixed(palette),
      terrain:Object.freeze({relief,landmark,turn,reach,rhythm}),
      sky:Object.freeze({weather,turn:-turn*.72,fog:atmospheric?.0136:ordinal%3===0?.0126:.0129}),
    });
    planetIds.push(zone);
  }
  systemList.push(Object.freeze({id,label,starId,direction,planets:fixed(planetIds)}));
}
export const EXO_SYSTEMS=fixed(systemList);
export const EXO_ZONES=Object.freeze(zoneRecords);
export const EXO_ZONE_IDS=fixed(EXO_SYSTEMS.flatMap(system=>system.planets));
export const EXO_STARS=Object.freeze(starRecords);
export const EXO_SPECIES=Object.freeze(speciesRecords);
export const EXO_PROVENANCE=Object.freeze({art:'Original procedural MOONSHOT geometry and palettes',externalAssets:false,fictional:true});
export const isExoZone=id=>typeof id==='string'&&Object.hasOwn(EXO_ZONES,id);
export const isExoStar=id=>typeof id==='string'&&Object.hasOwn(EXO_STARS,id);
