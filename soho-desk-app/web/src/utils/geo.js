/**
 * 客户表单的国家 / 城市字典：只让选，不让自由输入。
 *
 * 为什么 value 用英文简称：server/services/lang.js 按它猜对方语种，
 * PDF 报价单 / PI / CI / PL 直接拿它拼英文地址，所以不能改成中文值。
 * label 给中文对照，纯属中文界面里好找；切换国家会清空已选城市。
 */
export const COUNTRY_CITIES = [
  { value: 'USA', label: '美国 USA', cities: [
    ['纽约', 'New York'], ['芝加哥', 'Chicago'], ['洛杉矶', 'Los Angeles'], ['旧金山', 'San Francisco'],
    ['迈阿密', 'Miami'], ['休斯顿', 'Houston'], ['西雅图', 'Seattle'], ['波士顿', 'Boston'],
    ['亚特兰大', 'Atlanta'], ['达拉斯', 'Dallas'],
  ] },
  { value: 'Canada', label: '加拿大 Canada', cities: [
    ['多伦多', 'Toronto'], ['温哥华', 'Vancouver'], ['蒙特利尔', 'Montreal'], ['卡尔加里', 'Calgary'], ['渥太华', 'Ottawa'],
  ] },
  { value: 'Mexico', label: '墨西哥 Mexico', cities: [
    ['墨西哥城', 'Mexico City'], ['瓜达拉哈拉', 'Guadalajara'], ['蒙特雷', 'Monterrey'], ['蒂华纳', 'Tijuana'],
  ] },
  { value: 'Brazil', label: '巴西 Brazil', cities: [
    ['圣保罗', 'Sao Paulo'], ['里约热内卢', 'Rio de Janeiro'], ['桑托斯', 'Santos'], ['巴西利亚', 'Brasilia'],
    ['贝洛奥里藏特', 'Belo Horizonte'], ['阿雷格里港', 'Porto Alegre'], ['累西腓', 'Recife'],
  ] },
  { value: 'Argentina', label: '阿根廷 Argentina', cities: [
    ['布宜诺斯艾利斯', 'Buenos Aires'], ['罗萨里奥', 'Rosario'], ['科尔多瓦', 'Cordoba'], ['门多萨', 'Mendoza'],
  ] },
  { value: 'Chile', label: '智利 Chile', cities: [
    ['圣地亚哥', 'Santiago'], ['瓦尔帕莱索', 'Valparaiso'], ['康塞普西翁', 'Concepcion'], ['安托法加斯塔', 'Antofagasta'],
  ] },
  { value: 'Colombia', label: '哥伦比亚 Colombia', cities: [
    ['波哥大', 'Bogota'], ['麦德林', 'Medellin'], ['卡利', 'Cali'], ['巴兰基亚', 'Barranquilla'],
  ] },
  { value: 'Peru', label: '秘鲁 Peru', cities: [
    ['利马', 'Lima'], ['阿雷基帕', 'Arequipa'], ['特鲁希略', 'Trujillo'], ['卡亚俄', 'Callao'],
  ] },

  { value: 'UK', label: '英国 UK', cities: [
    ['伦敦', 'London'], ['曼彻斯特', 'Manchester'], ['伯明翰', 'Birmingham'], ['利物浦', 'Liverpool'],
    ['利兹', 'Leeds'], ['布里斯托', 'Bristol'], ['费利克斯托', 'Felixstowe'], ['格拉斯哥', 'Glasgow'],
  ] },
  { value: 'Germany', label: '德国 Germany', cities: [
    ['汉堡', 'Hamburg'], ['柏林', 'Berlin'], ['慕尼黑', 'Munich'], ['法兰克福', 'Frankfurt'],
    ['科隆', 'Cologne'], ['斯图加特', 'Stuttgart'], ['杜塞尔多夫', 'Dusseldorf'], ['不来梅', 'Bremen'],
  ] },
  { value: 'France', label: '法国 France', cities: [
    ['巴黎', 'Paris'], ['里昂', 'Lyon'], ['马赛', 'Marseille'], ['里尔', 'Lille'], ['南特', 'Nantes'], ['勒阿弗尔', 'Le Havre'],
  ] },
  { value: 'Netherlands', label: '荷兰 Netherlands', cities: [
    ['阿姆斯特丹', 'Amsterdam'], ['鹿特丹', 'Rotterdam'], ['海牙', 'The Hague'], ['埃因霍温', 'Eindhoven'], ['乌得勒支', 'Utrecht'],
  ] },
  { value: 'Italy', label: '意大利 Italy', cities: [
    ['米兰', 'Milan'], ['罗马', 'Rome'], ['那不勒斯', 'Naples'], ['都灵', 'Turin'], ['热那亚', 'Genoa'], ['博洛尼亚', 'Bologna'],
  ] },
  { value: 'Spain', label: '西班牙 Spain', cities: [
    ['马德里', 'Madrid'], ['巴塞罗那', 'Barcelona'], ['瓦伦西亚', 'Valencia'], ['塞维利亚', 'Seville'], ['毕尔巴鄂', 'Bilbao'],
  ] },
  { value: 'Portugal', label: '葡萄牙 Portugal', cities: [
    ['里斯本', 'Lisbon'], ['波尔图', 'Porto'], ['布拉加', 'Braga'], ['科英布拉', 'Coimbra'],
  ] },
  { value: 'Belgium', label: '比利时 Belgium', cities: [
    ['布鲁塞尔', 'Brussels'], ['安特卫普', 'Antwerp'], ['根特', 'Ghent'], ['列日', 'Liege'],
  ] },
  { value: 'Switzerland', label: '瑞士 Switzerland', cities: [
    ['苏黎世', 'Zurich'], ['日内瓦', 'Geneva'], ['巴塞尔', 'Basel'], ['伯尔尼', 'Bern'],
  ] },
  { value: 'Austria', label: '奥地利 Austria', cities: [
    ['维也纳', 'Vienna'], ['格拉茨', 'Graz'], ['林茨', 'Linz'], ['萨尔茨堡', 'Salzburg'],
  ] },
  { value: 'Poland', label: '波兰 Poland', cities: [
    ['华沙', 'Warsaw'], ['克拉科夫', 'Krakow'], ['格但斯克', 'Gdansk'], ['弗罗茨瓦夫', 'Wroclaw'], ['波兹南', 'Poznan'],
  ] },
  { value: 'Czech', label: '捷克 Czech', cities: [
    ['布拉格', 'Prague'], ['布尔诺', 'Brno'], ['俄斯特拉发', 'Ostrava'], ['比尔森', 'Plzen'],
  ] },
  { value: 'Hungary', label: '匈牙利 Hungary', cities: [
    ['布达佩斯', 'Budapest'], ['德布勒森', 'Debrecen'], ['塞格德', 'Szeged'], ['杰尔', 'Gyor'],
  ] },
  { value: 'Romania', label: '罗马尼亚 Romania', cities: [
    ['布加勒斯特', 'Bucharest'], ['克卢日', 'Cluj'], ['蒂米什瓦拉', 'Timisoara'], ['康斯坦察', 'Constanta'],
  ] },
  { value: 'Sweden', label: '瑞典 Sweden', cities: [
    ['斯德哥尔摩', 'Stockholm'], ['哥德堡', 'Gothenburg'], ['马尔默', 'Malmo'], ['乌普萨拉', 'Uppsala'],
  ] },
  { value: 'Denmark', label: '丹麦 Denmark', cities: [
    ['哥本哈根', 'Copenhagen'], ['奥胡斯', 'Aarhus'], ['欧登塞', 'Odense'], ['奥尔堡', 'Aalborg'],
  ] },
  { value: 'Norway', label: '挪威 Norway', cities: [
    ['奥斯陆', 'Oslo'], ['卑尔根', 'Bergen'], ['特隆赫姆', 'Trondheim'], ['斯塔万格', 'Stavanger'],
  ] },
  { value: 'Finland', label: '芬兰 Finland', cities: [
    ['赫尔辛基', 'Helsinki'], ['坦佩雷', 'Tampere'], ['图尔库', 'Turku'], ['奥卢', 'Oulu'],
  ] },
  { value: 'Greece', label: '希腊 Greece', cities: [
    ['雅典', 'Athens'], ['塞萨洛尼基', 'Thessaloniki'], ['比雷埃夫斯', 'Piraeus'], ['帕特雷', 'Patras'],
  ] },
  { value: 'Ireland', label: '爱尔兰 Ireland', cities: [
    ['都柏林', 'Dublin'], ['科克', 'Cork'], ['利默里克', 'Limerick'], ['高威', 'Galway'],
  ] },
  { value: 'Russia', label: '俄罗斯 Russia', cities: [
    ['莫斯科', 'Moscow'], ['圣彼得堡', 'Saint Petersburg'], ['叶卡捷琳堡', 'Yekaterinburg'],
    ['新西伯利亚', 'Novosibirsk'], ['喀山', 'Kazan'],
  ] },
  { value: 'Ukraine', label: '乌克兰 Ukraine', cities: [
    ['基辅', 'Kyiv'], ['哈尔科夫', 'Kharkiv'], ['敖德萨', 'Odesa'], ['第聂伯罗', 'Dnipro'],
  ] },
  { value: 'Turkey', label: '土耳其 Turkey', cities: [
    ['伊斯坦布尔', 'Istanbul'], ['安卡拉', 'Ankara'], ['伊兹密尔', 'Izmir'], ['布尔萨', 'Bursa'], ['安塔利亚', 'Antalya'],
  ] },

  { value: 'UAE', label: '阿联酋 UAE', cities: [
    ['迪拜', 'Dubai'], ['阿布扎比', 'Abu Dhabi'], ['沙迦', 'Sharjah'], ['杰贝阿里', 'Jebel Ali'], ['阿治曼', 'Ajman'],
  ] },
  { value: 'Saudi Arabia', label: '沙特 Saudi Arabia', cities: [
    ['利雅得', 'Riyadh'], ['吉达', 'Jeddah'], ['达曼', 'Dammam'], ['麦加', 'Mecca'], ['麦地那', 'Medina'],
  ] },
  { value: 'Qatar', label: '卡塔尔 Qatar', cities: [
    ['多哈', 'Doha'], ['沃克拉', 'Al Wakrah'], ['杜哈', 'Duhail'], ['鲁赛尔', 'Lusail'],
  ] },
  { value: 'Israel', label: '以色列 Israel', cities: [
    ['特拉维夫', 'Tel Aviv'], ['耶路撒冷', 'Jerusalem'], ['海法', 'Haifa'], ['贝尔谢巴', 'Beersheba'],
  ] },
  { value: 'Egypt', label: '埃及 Egypt', cities: [
    ['开罗', 'Cairo'], ['亚历山大', 'Alexandria'], ['吉萨', 'Giza'], ['塞得港', 'Port Said'],
  ] },
  { value: 'South Africa', label: '南非 South Africa', cities: [
    ['约翰内斯堡', 'Johannesburg'], ['开普敦', 'Cape Town'], ['德班', 'Durban'], ['比勒陀利亚', 'Pretoria'],
  ] },
  { value: 'Nigeria', label: '尼日利亚 Nigeria', cities: [
    ['拉各斯', 'Lagos'], ['阿布贾', 'Abuja'], ['卡诺', 'Kano'], ['伊巴丹', 'Ibadan'],
  ] },
  { value: 'Kenya', label: '肯尼亚 Kenya', cities: [
    ['内罗毕', 'Nairobi'], ['蒙巴萨', 'Mombasa'], ['基苏木', 'Kisumu'], ['纳库鲁', 'Nakuru'],
  ] },
  { value: 'Morocco', label: '摩洛哥 Morocco', cities: [
    ['卡萨布兰卡', 'Casablanca'], ['拉巴特', 'Rabat'], ['丹吉尔', 'Tangier'], ['马拉喀什', 'Marrakesh'],
  ] },

  { value: 'India', label: '印度 India', cities: [
    ['孟买', 'Mumbai'], ['新德里', 'New Delhi'], ['班加罗尔', 'Bangalore'], ['金奈', 'Chennai'],
    ['加尔各答', 'Kolkata'], ['海得拉巴', 'Hyderabad'], ['浦那', 'Pune'], ['艾哈迈达巴德', 'Ahmedabad'],
  ] },
  { value: 'Pakistan', label: '巴基斯坦 Pakistan', cities: [
    ['卡拉奇', 'Karachi'], ['拉合尔', 'Lahore'], ['伊斯兰堡', 'Islamabad'], ['费萨拉巴德', 'Faisalabad'],
  ] },
  { value: 'Bangladesh', label: '孟加拉国 Bangladesh', cities: [
    ['达卡', 'Dhaka'], ['吉大港', 'Chittagong'], ['库尔纳', 'Khulna'], ['拉杰沙希', 'Rajshahi'],
  ] },
  { value: 'Sri Lanka', label: '斯里兰卡 Sri Lanka', cities: [
    ['科伦坡', 'Colombo'], ['康提', 'Kandy'], ['加勒', 'Galle'], ['亭可马里', 'Trincomalee'],
  ] },
  { value: 'Vietnam', label: '越南 Vietnam', cities: [
    ['胡志明市', 'Ho Chi Minh City'], ['河内', 'Hanoi'], ['海防', 'Hai Phong'], ['岘港', 'Da Nang'], ['河静', 'Ha Tinh'],
  ] },
  { value: 'Thailand', label: '泰国 Thailand', cities: [
    ['曼谷', 'Bangkok'], ['清迈', 'Chiang Mai'], ['芭提雅', 'Pattaya'], ['宋卡', 'Songkhla'], ['北榄', 'Samut Prakan'],
  ] },
  { value: 'Indonesia', label: '印尼 Indonesia', cities: [
    ['雅加达', 'Jakarta'], ['泗水', 'Surabaya'], ['棉兰', 'Medan'], ['万隆', 'Bandung'], ['三宝垄', 'Semarang'],
  ] },
  { value: 'Malaysia', label: '马来西亚 Malaysia', cities: [
    ['吉隆坡', 'Kuala Lumpur'], ['槟城', 'Penang'], ['新山', 'Johor Bahru'], ['巴生', 'Klang'], ['亚庇', 'Kota Kinabalu'],
  ] },
  { value: 'Singapore', label: '新加坡 Singapore', cities: [
    ['新加坡', 'Singapore'], ['裕廊', 'Jurong'], ['樟宜', 'Changi'], ['兀兰', 'Woodlands'],
  ] },
  { value: 'Philippines', label: '菲律宾 Philippines', cities: [
    ['马尼拉', 'Manila'], ['宿务', 'Cebu'], ['达沃', 'Davao'], ['奎松', 'Quezon City'],
  ] },
  { value: 'Japan', label: '日本 Japan', cities: [
    ['东京', 'Tokyo'], ['大阪', 'Osaka'], ['名古屋', 'Nagoya'], ['横滨', 'Yokohama'], ['神户', 'Kobe'], ['福冈', 'Fukuoka'],
  ] },
  { value: 'South Korea', label: '韩国 South Korea', cities: [
    ['首尔', 'Seoul'], ['釜山', 'Busan'], ['仁川', 'Incheon'], ['大邱', 'Daegu'], ['蔚山', 'Ulsan'],
  ] },
  { value: 'Australia', label: '澳大利亚 Australia', cities: [
    ['悉尼', 'Sydney'], ['墨尔本', 'Melbourne'], ['布里斯班', 'Brisbane'], ['珀斯', 'Perth'], ['阿德莱德', 'Adelaide'],
  ] },
  { value: 'New Zealand', label: '新西兰 New Zealand', cities: [
    ['奥克兰', 'Auckland'], ['惠灵顿', 'Wellington'], ['基督城', 'Christchurch'], ['汉密尔顿', 'Hamilton'],
  ] },
  { value: 'China', label: '中国 China', cities: [
    ['上海', 'Shanghai'], ['深圳', 'Shenzhen'], ['广州', 'Guangzhou'], ['宁波', 'Ningbo'],
    ['北京', 'Beijing'], ['青岛', 'Qingdao'], ['厦门', 'Xiamen'], ['义乌', 'Yiwu'],
  ] },
];

/** 字典里的 label 是「中文 English」，拆出中文；英文部分可能带空格（South Korea），所以只取第一段 */
const zhOf = (label) => /^(\S+)\s/.exec(label)?.[1] || '';

/** 展示格式：China（中国）；未收录的值原样返回 */
export function countryLabel(value) {
  if (!value) return '';
  const item = COUNTRY_CITIES.find((c) => c.value === value);
  if (!item) return value;
  const zh = zhOf(item.label);
  return zh ? `${value}（${zh}）` : value;
}

/** 展示格式：Shanghai（上海）；未收录的值原样返回 */
export function cityLabel(country, value) {
  if (!value) return '';
  const item = COUNTRY_CITIES.find((c) => c.value === country);
  const pair = item?.cities.find(([, en]) => en === value);
  return pair ? `${pair[1]}（${pair[0]}）` : value;
}

export const COUNTRIES = COUNTRY_CITIES.map(({ value, label }) => {
  const zh = zhOf(label);
  return { value, label: zh ? `${value}（${zh}）` : value };
});

/** 取某国家的城市选项；未收录的国家返回空数组 */
export function citiesOf(country) {
  const item = COUNTRY_CITIES.find((c) => c.value === country);
  return item ? item.cities.map(([zh, en]) => ({ value: en, label: `${en}（${zh}）` })) : [];
}
