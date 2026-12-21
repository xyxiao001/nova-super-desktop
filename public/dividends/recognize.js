import * as ort from './ort.wasm.min.mjs';
import {init} from './esearch-ocr.js';
ort.env.wasm.numThreads=1;
const engine = await init({ort,det:{input:'ch_PP-OCRv3_det_infer.onnx'},rec:{input:'ch_PP-OCRv3_rec_infer.onnx',decodeDic:await (await fetch('keys.txt')).text(),imgh:48}});
export const scan = image => engine.ocr(image);

export async function holdings(image, list) {
  const {src} = await scan(image);
  const cells = src.map(({text,box})=>({
    text:text.replace(/\s/g,''), x:box[0][0], y:box[0][1], height:box[3][1]-box[0][1]
  }));
  const raw_text = cells.map(c=>c.text).join('\n');
  const hk = /港股|港币|HK\$/.test(raw_text);
  const sharesHead = cells.find(c=>/^(持仓|持股|数量|持有|股份)/.test(c.text));
  const costHead = cells.find(c=>/成本/.test(c.text));
  const names = new Map();
  const codes = new Map(list.map(item=>[item.code,item]));
  const nameHead = cells.find(c=>/名称|代码/.test(c.text));
  for (const item of list) {
    const key = item.name.replace(/\s/g,'');
    if (!names.has(key)) names.set(key,[]);
    names.get(key).push(item);
  }
  const rows=[];
  for (const cell of cells) {
    const codeCell = nameHead && Math.abs(nameHead.x-cell.x)<cell.height*3 && codes.get(cell.text);
    const alternatives = codeCell ? [codeCell] : names.get(cell.text);
    if (!alternatives) continue;
    const line = cells.filter(c=>Math.abs(c.y-cell.y)<cell.height*1.75);
    const stock = alternatives.find(a=>line.some(c=>c.text===a.code)) ||
      alternatives.find(a=>(a.market==='HK')===hk) || alternatives[0];
    if (codeCell && rows.some(row=>row.code===stock.code)) continue;
    const numberAt = head => {
      if (!head) return null;
      const col = line.filter(c=>Math.abs(c.x-head.x)<cell.height*3 && /^\d/.test(c.text))
        .sort((a,b)=>Math.abs(a.y-cell.y)-Math.abs(b.y-cell.y));
      return col.length ? Number(col[0].text.replace(/,/g,'').split('/')[0]) : null;
    };
    const shares=numberAt(sharesHead);
    const review_reasons=[];
    if (alternatives.length>1) review_reasons.push('同名股票同时存在于 A 股与港股，请确认市场');
    if (!shares) review_reasons.push('未识别到持股数量，请补充');
    rows.push({...stock,shares,cost:numberAt(costHead),review_reasons,
      alternatives,raw_text:line.map(c=>c.text).join(' '),confidence:review_reasons.length?'review':'high'});
  }
  return {raw_text,lines_count:cells.length,rows};
}
