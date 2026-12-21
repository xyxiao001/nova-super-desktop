const json = async url => (await fetch(url)).json();
const dateCN = () => new Date(Date.now()+28800000).toISOString().slice(0,10);
const day = 86400000;
const round = (n,d=6) => Number(n.toFixed(d));
const universe = json('universe.json').then(r=>r.data);
let rates, funds, hkFunds;

async function quotes(symbols) {
  const response = await fetch('https://qt.gtimg.cn/q='+symbols.join(','));
  const text = new TextDecoder('gb18030').decode(await response.arrayBuffer());
  return Object.fromEntries(Array.from(text.matchAll(/v_(\w+)="([^"]+)"/g),m=>[m[1],m[2].split('~')]));
}

async function exchange() {
  const {whHKDCNY:h,whUSDCNY:u} = await quotes(['whHKDCNY','whUSDCNY']);
  return {HKDCNY:+h[3],USDCNY:+u[3],updatedAt:h[21],fallback:false};
}

async function report(code,reportName,columns,sortColumns,limit) {
  const hk = reportName==='RPT_HKF10_MAIN_DIVBASIC';
  const url='https://datacenter-web.eastmoney.com/'+(hk?'securities/':'')+'api/data/v1/get?';
  const query=new URLSearchParams({reportName,columns,sortColumns,sortTypes:'-1',
    filter:'(SECURITY_CODE="'+code+'")'+(hk?'(IS_BFP="0")':''),pageSize:500});
  const rows=[];
  for(let page=1;page<=limit;page++){
    query.set('pageNumber',page);
    const {result,message,success}=await json(url+query);
    if(!result) {
      if(hk && success===false && !/为空|无数据/.test(message)) throw Error('港股分红数据源返回异常');
      if(!hk && success===false && reportName==='RPT_SHAREBONUS_DET') throw Error('分红数据源返回异常');
      break;
    }
    rows.push(...result.data);
    if(page>=result.pages) break;
  }
  return rows;
}

function hkCash(plan,fx) {
  const [main,equiv] = plan.normalize('NFKC').split(/相当于|折合|约合|即/);
  const payments = [];
  for(const m of main.matchAll(/每\s*(\d*)\s*股(?:派息|派发?|分派|现金股息|现金红利|股息|红利)?\s*(港币|港元|人民币|美元|HKD|RMB|CNY|USD)?\s*(\d+(?:\.\d+)?)\s*(港元|港币|人民币|美元|元)?/g)){
    if(/^[股份]/.test(main.slice(m.index+m[0].length))) continue;
    payments.push({currency:m[2]||m[4],value:+m[3]/Number(m[1]||1)});
  }
  if(!payments.length) return null;
  const hk = payments.filter(p=>/港币|港元|HKD/.test(p.currency));
  if(hk.length) return round(hk.reduce((s,p)=>s+p.value,0));
  const alt=equiv?.match(/(?:港币|港元|HKD)\s*([\d.]+)/);
  if(alt) return +alt[1];
  const currency=payments[0].currency;
  const amount=payments.filter(p=>!p.currency||p.currency===currency).reduce((s,p)=>s+p.value,0);
  if(/人民币|CNY|RMB/.test(currency)) return round(amount/fx.HKDCNY);
  if(/美元|USD/.test(currency)) return round(amount*fx.USDCNY/fx.HKDCNY);
  return round(amount);
}

function dividends(records,hk,fx,today) {
  const history=[], upcoming=[], seen=new Set(), years=new Map();
  for(const r of records) {
    const plan=hk?r.PLAN_EXPLAIN:r.IMPL_PLAN_PROFILE;
    const dps=hk?hkCash(plan||'',fx):round(r.PRETAX_BONUS_RMB/10);
    if(!(dps>0)) continue;
    const exDate=r.EX_DIVIDEND_DATE?.slice(0,10).replaceAll('/','-');
    const reportDate=r.REPORT_DATE?.slice(0,10);
    const past=exDate && exDate<=today;
    const periodLabel=hk?[r.YEAR+'年',r.REPORT_TYPE].join(' '):
      r.PERIOD_LABEL || (reportDate?.slice(0,4)+({'03':'一季报','06':'中报','09':'三季报','12':'年报'}[reportDate?.slice(5,7)]));
    const progress=hk?(past?'已除净':exDate?'待除净':'已公告待除净'):r.ASSIGN_PROGRESS;
    const key=[exDate||(hk?periodLabel:reportDate),dps].join('/');
    if(seen.has(key)) continue;
    if(!exDate){
      if(!(Date.parse(hk?r.NOTICE_DATE?.slice(0,10):reportDate)>=Date.parse(today)-(hk?420:550)*day)) continue;
      if(!hk && /停止|取消|不分配|预披露|未通过/.test(progress)) continue;
    }
    seen.add(key);
    const event={dps,plan,exDate,reportDate,periodLabel,progress,payDate:r.DIVIDEND_DATE?.slice(0,10).replaceAll('/','-')};
    if(!past){upcoming.push(event);continue}
    const year=+exDate.slice(0,4);
    if(year<+today.slice(0,4)-10) continue;
    history.push(event);
    if(!years.has(year)) years.set(year,{year,dps:0,events:0});
    const annual=years.get(year);
    annual.dps=round(annual.dps+dps);
    annual.events++;
  }
  history.sort((a,b)=>b.exDate.localeCompare(a.exDate));
  upcoming.sort((a,b)=>(a.exDate||'9999').localeCompare(b.exDate||'9999'));
  const ttmEvents=history.filter(e=>Date.parse(e.exDate)>Date.parse(today)-365*day);
  const ttmDps=round(ttmEvents.reduce((s,e)=>s+e.dps,0));
  return {history,annual:[...years.values()].sort((a,b)=>a.year-b.year),upcoming:upcoming.slice(0,4),
    ttmEvents,ttmDps,hasDividend:ttmDps>0,lastExDate:history[0]?.exDate,dividendCount:history.length};
}

async function priceSeries(symbol) {
  const res=await json('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+symbol+',day,,,2500,');
  return res.data[symbol].day.map(row=>[row[0],Number(row[2])]);
}

function percentiles(prices,financials,view,price,hk,today) {
  const events=view.history.map(e=>[Date.parse(e.exDate),e.dps]);
  const values=financials.map(r=>({time:Date.parse((hk?r.REPORT_DATE:r.TRADE_DATE).slice(0,10)),
    pe:hk?r.EPS_TTM:r.PE_TTM,pb:hk?r.BPS:r.PB_MRQ}));
  const ratio=(p,v)=>v>0?(hk?p/v:v):null;
  const current={price,divYield:view.ttmDps>0?view.ttmDps/price:null,
    pe:ratio(price,values[0]?.pe),pb:ratio(price,values[0]?.pb)};
  const samples=prices.map(([date,close])=>{
    const time=Date.parse(date);
    const ttm=events.reduce((sum,[t,d])=>t<=time && t>time-365*day?sum+d:sum,0);
    const fin=hk?values.find(r=>r.time+90*day<=time):null;
    return {time,price:close,divYield:ttm/close,pe:ratio(close,fin?.pe),pb:ratio(close,fin?.pb)};
  });
  const windows={};
  for(const years of [1,3,5,10]){
    const cutoff=Date.parse((Number(today.slice(0,4))-years)+today.slice(4));
    const win={};
    for(const key of Object.keys(current)){
      const rows=!hk && ['pe','pb'].includes(key)?values:samples;
      const series=rows.filter(r=>r.time>cutoff && r[key]>0);
      win[key]=current[key]>0 && series.length>=5?
        round(series.filter(r=>r[key]<=current[key]).length*100/series.length,1):null;
    }
    windows[years+'y']=win;
  }
  return {current,windows};
}

async function stock(code) {
  const info=(await universe).list.find(s=>s.code===code);
  const hk=info.market==='HK';
  const hkFund=hk && (await (hkFunds??=json('hk_fund.json'))).items.find(s=>s.code===code);
  const isFund=!!(info.isFund||hkFund);
  const fundType=hkFund?.type||info.type;
  const symbol=info.market.toLowerCase()+code;
  const asOf=dateCN();
  const quoteKey=hk?'r_'+symbol:symbol;
  const fundData=async()=>{
    if(!hk) return (await (funds??=json('funds.json')))[code];
    return {records:(await json('hk_records.json'))[code]};
  };
  const [q,fx,div,prices,valuation]=await Promise.all([
    quotes([quoteKey]),rates,
    isFund?fundData():report(code,hk?'RPT_HKF10_MAIN_DIVBASIC':'RPT_SHAREBONUS_DET','ALL',hk?'NOTICE_DATE':'REPORT_DATE',5).then(records=>({records})),
    // 原版 get_stock 将历史价格与估值的失败隔离在分位计算内。
    hk||isFund?priceSeries(symbol).catch(()=>[]):null,
    isFund?[]:(hk?report(code,'RPT_HKF10_FN_MAININDICATOR','REPORT_DATE,REPORT_TYPE,EPS_TTM,BPS','REPORT_DATE',1):
      report(code,'RPT_VALUEANALYSIS_DET','TRADE_DATE,CLOSE_PRICE,PE_TTM,PB_MRQ','TRADE_DATE',7)).catch(()=>[])
  ]);
  const parts=q[quoteKey];
  const price=Number(parts[3]);
  const view=dividends(div.records,hk,fx,asOf);
  const series=hk||isFund?prices:valuation.filter(r=>r.CLOSE_PRICE>0).map(r=>[r.TRADE_DATE.slice(0,10),r.CLOSE_PRICE]);
  const stats=percentiles(series,valuation,view,price,hk,asOf);
  return {...info,...view,isFund,fundType,securityType:isFund?fundType:'STOCK',fee:div.fee,
    price,asOf,currency:hk?'HKD':'CNY',changePct:+parts[32],quoteTime:parts[30],
    fxToCny:hk?fx.HKDCNY:1,fxUpdatedAt:hk?fx.updatedAt:null,fxFallback:false,
    ttmYield:price>0?round(view.ttmDps/price):null,pe:stats.current.pe,pb:stats.current.pb,
    percentiles:stats,errors:[]};
}

export async function api(url,options) {
  const {pathname,searchParams}=new URL(url,location.href);
  switch(pathname){
    case '/api/universe': return universe;
    case '/api/meta':
      rates=exchange();
      return {asOf:dateCN(),platform:'web',capabilities:{ocr:true},fx:await rates};
    case '/api/stock': return stock(searchParams.get('code'));
    case '/api/screener': return screenStocks(Object.fromEntries(searchParams));
    case '/api/ocr': {
      const {holdings}=await import('./recognize.js');
      return holdings(JSON.parse(options.body).image,(await universe).list);
    }
  }
}

async function screenStocks(params){
  const {scope,sort,pct_period:period}=params;
  const limit=Number(params.limit),evalLimit=Number(params.eval_limit);
  const scopes=scope==='all'?['a_stock','hk_stock','a_fund','hk_fund']:[scope];
  const snapshots=await Promise.all(scopes.map(s=>json(s+'.json')));
  const all=snapshots.flatMap(s=>s.items);
  const [field,direction]=sort.split('_');
  const key=field.replace(/Pct$/,'');
  const column={divYield:'dividendYield',mcap:'marketCap'}[key]||key;
  const pctSort=field.endsWith('Pct');
  const byValue=read=>(a,b)=>{
    const x=read(a),y=read(b);
    if(x==null || y==null) return Number(x==null)-Number(y==null);
    return direction==='asc'?x-y:y-x;
  };
  const within=(name,value)=>{
    const min=params[name+'_min'],max=params[name+'_max'];
    return (!min || (value!=null && value>=Number(min))) &&
      (!max || (value!=null && value<=Number(max)));
  };
  const candidates=all.filter(r=>within('yield',r.dividendYield==null?null:r.dividendYield*100)
    && within('pe',r.pe) && within('pb',r.pb) && within('mcap',r.marketCap))
    .sort(byValue(r=>r[column]));
  const pctFilter=params.div_pct_min || params.pe_pct_max || params.pb_pct_max;
  const pool=candidates.slice(0,pctFilter||pctSort?evalLimit:limit);
  let index=0;
  async function evaluate(){
    while(index<pool.length){
      const row=pool[index++];
      try {
        const live=await stock(row.code);
        row.percentiles=live.percentiles;
        row.price=live.price??row.price;
        row.dividendYield=live.ttmYield??row.dividendYield;
        row.pe=live.pe??row.pe;
        row.pb=live.pb??row.pb;
      } catch(error) {
        row.percentiles=null;
        row.pctError=error.message;
      }
    }
  }
  await Promise.all(Array.from({length:8},evaluate));
  const windowFor=r=>r.percentiles?.windows[period];
  const matched=pool.filter(r=>within('div_pct',windowFor(r)?.divYield) &&
    within('pe_pct',windowFor(r)?.pe) && within('pb_pct',windowFor(r)?.pb));
  matched.sort(byValue(r=>pctSort?windowFor(r)?.[key]:r[column]));
  return {scope,sort,pctPeriod:period,limit,evalLimit,asOf:snapshots[0].asOf,
    snapshotCount:all.length,candidateCount:candidates.length,evaluatedCount:pool.length,
    matchedCount:matched.length,items:matched.slice(0,limit)};
}
