// 分享只序列化报告字段，绝不传递账户对象。
const portion = (value, total) => total > 0 ? +(100 * value / total).toFixed(2) : null;
export function portfolio(ctx, amounts) {
  const {totals:t, okRows, rows}=ctx;
  const byCode=new Map();
  let hk=0;
  for (const r of okRows) {
    if (!byCode.has(r.code)) byCode.set(r.code,{code:r.code,name:r.name,mv:0,cash:0});
    const item=byCode.get(r.code);
    item.mv+=r.mvCny;
    item.cash+=r.netCny;
    if(r.hk) hk+=r.mvCny;
  }
  const positions=Array.from(byCode.values()).sort((a,b)=>b.mv-a.mv);
  const items=positions.map(({name,code,mv,cash})=>({
    name,code,weight:portion(mv,t.mvCny),dividend:portion(cash,t.netCny),yieldRate:portion(cash,mv),
    ...amounts && {mv:+mv.toFixed(2),cash:+cash.toFixed(2)}
  }));
  return {
    date:new Date(Date.now()+28800000).toISOString().slice(0,10),
    total:rows.length,included:okRows.length,amounts,items,
    top:portion(positions.slice(0,3).reduce((s,i)=>s+i.mv,0),t.mvCny),
    hk:portion(hk,t.mvCny),rate:portion(t.netCny,t.mvCny),
    ...amounts && {mv:+t.mvCny.toFixed(2),cash:+t.netCny.toFixed(2)}
  };
}

export function reportUrl(snapshot) {
  const url=new URL('report.html',location.href);
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot));
  url.hash=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
  return url.href;
}

export function downloadReport(canvas) {
  canvas.toBlob(blob=>{
    const link=document.createElement('a');
    link.download='攒股收息-持仓分析.png';
    link.href=URL.createObjectURL(blob);
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  });
}

export function paintReport(canvas,data) {
  const green='#0b5043',dark='#192e2a',muted='#60766f',gold='#e9bf71';
  const {items,amounts}=data;
  const rowHeight=amounts?110:92;
  const height=638+items.length*rowHeight;
  canvas.width=1080;
  canvas.height=height*1.2;
  const c=canvas.getContext('2d');
  c.scale(1.2,1.2);
  const rect=(x,y,w,h,color)=>{
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  };
  const label=(s,x,y,size,color=dark,bold=500,align='left',width=810)=>{
    c.font=bold+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillStyle=color;
    c.textAlign=align;
    c.fillText(s,x,y,width);
  };
  const pct=n=>n==null?'—':n.toFixed(2)+'%';
  const cash=n=>'¥ '+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  rect(0,0,900,height,'#fff');
  const sky=c.createLinearGradient(0,0,900,285);
  sky.addColorStop(0,'#073d35');
  sky.addColorStop(1,'#167460');
  rect(0,0,900,285,sky);
  c.save();
  c.beginPath(); c.rect(0,0,900,285); c.clip();
  for(let i=0;i<35;i++){
    c.strokeStyle='rgba(243,217,151,.2)';
    c.beginPath();
    c.moveTo(260,315+i*3);
    c.bezierCurveTo(606,220+i*3,752,329-i,956,131+i*3);
    c.stroke();
  }
  c.restore();
  label('攒股收息   /   持仓分析',46,64,32,'#fff',700);
  label(data.date+'   ·   只读快照',854,63,23,'#d1e7dc',500,'right');
  const values=amounts?
    [['税后股息率',pct(data.rate)],['持仓市值',cash(data.mv)],['年度税后股息',cash(data.cash)]]:
    [['税后股息率',pct(data.rate)],['前 '+Math.min(3,items.length)+' 大仓位',pct(data.top)],['港股仓位',pct(data.hk)]];
  values.forEach(([key,value],i)=>{
    const x=[46,313,604][i];
    label(key,x,146,24,'#d3eadf');
    label(value,x,221,i?42:56,i?'#fff':gold,650,'left',247);
  });
  label('持仓结构',46,351,31,green,700);
  label(items.length+' 只标的  ·  已计入 '+data.included+' / '+data.total+' 笔持仓',854,350,22,muted,500,'right');
  rect(38,384,824,54,'#f1f6f3');
  const columns=[516,691,846];
  label('股票 / 基金',51,420,22,muted);
  ['仓位占比','股息贡献','税后股息率'].forEach((s,i)=>label(s,columns[i],420,22,muted,500,'right'));
  items.forEach((r,i)=>{
    const y=438+i*rowHeight;
    label(r.name,48,y+39,28,dark,650,'left',300);
    label(r.code,48,y+73,21,muted);
    [r.weight,r.dividend,r.yieldRate].forEach((v,j)=>{
      label(pct(v),columns[j],y+44,26,j===2?green:dark,600,'right');
      if(j<2){
        rect(columns[j]-115,y+60,115,6,'#e7efec');
        rect(columns[j]-115,y+60,115*v/100,6,j?gold:'#26937a');
      }
    });
    if(amounts)label('市值 '+cash(r.mv)+'    ·    股息 '+cash(r.cash),846,y+94,20,muted,500,'right',540);
    rect(46,y+rowHeight-1,808,1,'#dbe7e1');
  });
  const leader=items.slice().sort((a,b)=>b.dividend-a.dividend)[0];
  if(leader?.dividend>0) {
    const y=height-182;
    rect(42,y,816,62,'#eef7f3');
    label(leader.name+' 贡献了 '+pct(leader.dividend)+' 的税后股息，占持仓市值的 '+pct(leader.weight)+'。',58,y+40,23,green,600,'left',784);
  }
  label('按近 12 个月现金分红和当前仓位、税率估算，未扣基金持有费。',46,height-74,22,muted);
  label(amounts?'金额已折算成人民币。数据仅供参考。':'仅展示比例，未分享金额、股数和成本。',46,height-35,22,muted);
}
