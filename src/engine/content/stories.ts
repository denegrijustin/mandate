/** Real local projects a company would care about, spotted in headlines. The first match wins, so the most particular
 *  subjects come first. `kind` is the sort of company that joins the town when it is not there yet. */
export interface Story { id: string; name: string; test: RegExp; not?: RegExp; kind: string; pledges: string[] }
const st = (id: string, name: string, kind: string, words: string, pledges: string[], not?: RegExp): Story => ({ id, name, kind, test: new RegExp(`\\b(?:${words})\\b`, 'i'), pledges, ...(not ? { not } : {}) });
/** Damage, charity and nostalgia mention the same things without anything being decided. */
export const NOISE = /\b(?:tornado(?:es)?|floods?|storm|hurricane|outages?|main break|damag\w+|toys?|donat\w+|chocolate|k-9|recogni[sz]ed|celebrat\w+|history|past|podcast|newsmakers|heat|stuck|theft|stolen|arrest\w*)\b/i;
export const STORIES: Story[] = [
  st('stadium', 'a stadium', 'club', 'stadiums?|ballparks?|ball park|(?:downtown|new|spurs|sports|hockey|event|multipurpose) arena', ['stadium', 'ballpark'], /\b(?:at|near|outside) (?:the )?\S* ?(?:stadium|ballpark|arena)\b/i),
  st('data', 'data centers', 'data', 'data cent(?:er|re)s?|data campus(?:es)?', ['data-campus', 'cheap-water']),
  st('casino', 'a casino', 'casino', 'casinos?|racinos?', ['gaming-floor'], /\bcasino night\b/i),
  st('landfill', 'the landfill', 'hauling', 'landfills?', ['landfill']),
  st('trash', 'trash service', 'hauling', '(?:trash|garbage|waste|recycling) (?:contracts?|haulers?|service|collection|pickup)', ['no-bid']),
  st('wells', 'drilling and pipelines', 'oil', '(?:oil|gas|injection) wells?|(?:oil|gas) drilling|fracking|(?:oil|gas) pipelines?', ['wells']),
  st('mine', 'a mine', 'mining', 'quarr(?:y|ies)|(?:gold|copper|lithium|coal|silver|gravel|sand|uranium) min(?:e|es|ing)|open[- ]pit|lithium', ['blasting'], /\bhistory\b/i),
  st('feedlot', 'a feedlot', 'cattle', 'feedlots?|cafos?|cattle yards?|(?:hog|dairy) (?:barns?|confinements?)', ['feedlot']),
  st('chicken', 'chicken houses', 'poultry', '(?:chicken|poultry) (?:houses?|barns?|farms?|plants?)', ['chicken-houses']),
  st('cameras', 'street cameras', 'tech', '(?:surveillance|street|flock) cameras?|license[- ]plate (?:readers?|cameras?)', ['cameras']),
  st('warehouse', 'warehouses and trucks', 'freight', 'warehouses?|distribution (?:center|hub)s?|logistics (?:center|park|hub)|truck (?:routes?|traffic|stops?)|industrial parks?|intermodal', ['access-road', 'truck-route']),
  st('chips', 'a chip plant', 'chips', 'semiconductors?|chip (?:plant|factory|maker)s?', ['plant-deal']),
  st('plant', 'a new plant', 'steel', '(?:manufacturing|assembly|auto|battery) plants?|factory', ['plant-deal'], /\b(?:clos\w+|unioniz\w+|incident|fire|explosion|museum|workers)\b/i),
  st('line', 'power lines', 'power', 'substations?|(?<!water )transmission lines?|power lines?|high-voltage', ['substation'], /\bdowned\b/i),
  st('power-bills', 'power bills', 'power', '(?:electric|electricity|power|energy) (?:rates?|bills?)', ['rate-rise']),
  st('insurance', 'home insurance', 'insurance', '(?:home|homeowners?|property|flood) insurance', ['premiums']),
  st('wage', 'the minimum wage', 'markets', 'minimum wage|living wage', ['wage-rule']),
  st('district', 'a big development', 'homes', 'mixed-use|redevelop\\w*|entertainment district|convention center|town center|master[- ]plan(?:ned)?|megaprojects?|downtown (?:project|development|plan|district)|theme park', ['district'], /\b(?:redevelopment (?:authority|agency|commission))\b/i),
  st('resort', 'a resort', 'resort', 'resorts?|(?:sale|selling|sell) of (?:public|park) ?land', ['public-land']),
  st('homes', 'new homes', 'homes', 'subdivisions?|rezon\\w+|housing (?:developments?|projects?|plan|complex)|apartment (?:complex|project|building|plan)s?|townhomes?|townhouses|new (?:homes|houses|apartments)|\\d+[- ](?:homes?|units?|apartments|houses|lots?)', ['subdivision', 'builder-fees'], /\b(?:fire|evacuat\w+|preservation|homeless|data cent\w+)\b/i),
];
export const STORY: Record<string, Story> = Object.assign(Object.create(null) as Record<string, Story>, Object.fromEntries(STORIES.map((x) => [x.id, x])));
