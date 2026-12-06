(function(){"use strict";
  const kanvisOriginalTextMarkup=new WeakMap();
  function kanvisCompactText(value){return String(value==null?"":value).replace(/\s+/g," ").trim()}
  function kanvisTextPoint(root,offset){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node=walker.nextNode(),consumed=0,last=null;
    while(node){
      last=node;
      const length=(node.nodeValue||"").length;
      if(offset<=consumed+length)return {node:node,offset:Math.max(0,offset-consumed)};
      consumed+=length;
      node=walker.nextNode();
    }
    return last?{node:last,offset:(last.nodeValue||"").length}:{node:root,offset:root.childNodes.length};
  }
  function kanvisTextFragment(value){
    const fragment=document.createDocumentFragment();
    String(value).split(/\r?\n/).forEach(function(part,index){
      if(index)fragment.appendChild(document.createElement("br"));
      if(part)fragment.appendChild(document.createTextNode(part));
    });
    return fragment;
  }
  function kanvisSetEditableText(target,value){
    if(!target)return;
    let original=kanvisOriginalTextMarkup.get(target);
    if(!original){original={html:target.innerHTML,text:target.textContent||""};kanvisOriginalTextMarkup.set(target,original)}
    const next=String(value==null?"":value);
    target.innerHTML=original.html;
    if(kanvisCompactText(next)===kanvisCompactText(original.text))return;
    const previous=target.textContent||"";
    let prefix=0;
    while(prefix<previous.length&&prefix<next.length&&previous[prefix]===next[prefix])prefix++;
    let suffix=0;
    while(suffix<previous.length-prefix&&suffix<next.length-prefix&&previous[previous.length-1-suffix]===next[next.length-1-suffix])suffix++;
    const start=kanvisTextPoint(target,prefix);
    const end=kanvisTextPoint(target,previous.length-suffix);
    const range=document.createRange();
    range.setStart(start.node,start.offset);
    range.setEnd(end.node,end.offset);
    range.deleteContents();
    const replacement=next.slice(prefix,next.length-suffix);
    if(replacement)range.insertNode(kanvisTextFragment(replacement));
  }
  function kanvisSafeLayerId(value){return String(value==null?"":value).replace(/[^a-zA-Z0-9._-]/g,"")}
  function kanvisLayerTarget(id){
    const safe=kanvisSafeLayerId(id);
    const declared=document.querySelector('[data-editable-layer="'+safe+'"]');
    if(declared)return declared;
    if(safe.indexOf("avatar-")===0){
      const av=document.getElementById("avatar-wrap");
      if(av)return av;
    }
    const short=safe.replace(/^(?:layer|scene)-/,"");
    return document.getElementById(safe)||document.getElementById("host-"+short)||document.getElementById(short)||document.getElementById("source-"+short);
  }
  function kanvisRenameClone(root,sourceId,nextId){
    const source=kanvisSafeLayerId(sourceId),next=kanvisSafeLayerId(nextId);
    const nodes=[root].concat(Array.from(root.querySelectorAll("[data-editable-layer],[data-editable-text],[data-card-id]")));
    nodes.forEach(function(node){
      if(node.dataset.editableLayer===source)node.dataset.editableLayer=next;
      if(node.dataset.editableText===source)node.dataset.editableText=next;
      if(node.dataset.cardId===source)node.dataset.cardId=next;
    });
    if(root.id)root.id=root.id+"--"+next;
  }
  function kanvisResolveLayerTarget(layer){
    let target=kanvisLayerTarget(layer.id);
    if(target||!layer.sourceLayerId)return target;
    const sourceTarget=kanvisLayerTarget(layer.sourceLayerId);
    if(!sourceTarget)return null;
    const sourceClip=sourceTarget.matches(".clip")?sourceTarget:sourceTarget.closest(".clip");
    if(!sourceClip||!sourceClip.parentNode)return null;
    const clone=sourceClip.cloneNode(true);
    kanvisRenameClone(clone,layer.sourceLayerId,layer.id);
    clone.dataset.kanvisDerivedLayer=kanvisSafeLayerId(layer.id);
    if(clone.classList.contains("card-host"))clone.style.opacity="1";
    sourceClip.parentNode.insertBefore(clone,sourceClip.nextSibling);
    target=kanvisLayerTarget(layer.id);
    return target;
  }
  function kanvisApplyMotionSlots(layer){
    if(!layer||!layer.motionProps||typeof layer.motionProps!=="object")return;
    const slots=layer.motionProps.textSlots;
    if(!slots||typeof slots!=="object")return;
    const setter=typeof window.__KANVIS_SET_EDITABLE_TEXT__==="function"?window.__KANVIS_SET_EDITABLE_TEXT__:kanvisSetEditableText;
    Object.keys(slots).forEach(function(key){
      const safeKey=kanvisSafeLayerId(key);
      const el=document.querySelector('[data-kanvis-slot="'+safeKey+'"]');
      if(el&&typeof slots[key]==="string")setter(el,slots[key]);
    });
  }
  function kanvisApplyTypography(target,layer){
    if(!target||!layer)return;
    const safeId=kanvisSafeLayerId(layer.id);
    const nodes=Array.from(document.querySelectorAll('[data-editable-text="'+safeId+'"]'));
    const styleNodes=nodes.length?nodes:[target];
    const ts=layer.textStyle;
    if(ts&&typeof ts==="object"){
      if(ts.fontFamily){
        target.style.fontFamily=String(ts.fontFamily);
        target.dataset.kanvisStyled="1";
        target.querySelectorAll("*").forEach(function(child){
          if(child&&child.style){
            child.style.fontFamily=String(ts.fontFamily);
            child.dataset.kanvisFontApplied="1";
          }
        });
      }
      styleNodes.forEach(function(styleNode){
        if(!styleNode)return;
        styleNode.dataset.kanvisStyled="1";
        if(ts.fontFamily)styleNode.style.fontFamily=String(ts.fontFamily);
        if(Number.isFinite(ts.fontSize))styleNode.style.fontSize=ts.fontSize+"px";
        if(Number.isFinite(ts.fontWeight))styleNode.style.fontWeight=String(ts.fontWeight);
        if(ts.color){
          styleNode.style.color=String(ts.color);
          styleNode.querySelectorAll("span").forEach(function(sp){
            if(!sp.dataset.kanvisOrigColor)sp.dataset.kanvisOrigColor=sp.style.color||"__CSS__";
            sp.style.color=String(ts.color);
          });
        }
        if(ts.backgroundColor)styleNode.style.background=String(ts.backgroundColor);
        if(ts.textAlign)styleNode.style.textAlign=String(ts.textAlign);
      });
    }else{
      if(target.dataset&&target.dataset.kanvisStyled==="1"){
        target.style.fontFamily="";
        delete target.dataset.kanvisStyled;
      }
      target.querySelectorAll('[data-kanvis-font-applied="1"]').forEach(function(child){
        child.style.fontFamily="";
        delete child.dataset.kanvisFontApplied;
      });
      styleNodes.forEach(function(styleNode){
        if(!styleNode||!styleNode.dataset||styleNode.dataset.kanvisStyled!=="1")return;
        styleNode.style.fontFamily="";
        styleNode.style.fontSize="";
        styleNode.style.fontWeight="";
        styleNode.style.color="";
        styleNode.style.background="";
        styleNode.style.textAlign="";
        styleNode.querySelectorAll("span[data-kanvis-orig-color]").forEach(function(sp){
          sp.style.color=sp.dataset.kanvisOrigColor==="__CSS__"?"":sp.dataset.kanvisOrigColor;
          delete sp.dataset.kanvisOrigColor;
        });
        delete styleNode.dataset.kanvisStyled;
      });
    }
  }
  function kanvisApplySingleAvatarBox(target,layer){
    if(!target||!layer)return;
    target.style.inset="auto";
    target.style.left=layer.x+"px";target.style.top=layer.y+"px";
    target.style.width=layer.width+"px";target.style.height=layer.height+"px";
    if(Math.abs(layer.rotation||0)>0.001){
      target.style.transform="rotate("+layer.rotation+"deg)";
      target.dataset.kanvisRotated="1";
    }else if(target.dataset.kanvisRotated==="1"){
      target.style.transform="";
      delete target.dataset.kanvisRotated;
    }
    target.style.display=layer.visible===false?"none":"";
    if(Number.isFinite(layer.opacity))target.style.opacity=String(layer.opacity);
    if(layer.borderRadius){
      const br=typeof layer.borderRadius==="number"?layer.borderRadius+"px":String(layer.borderRadius);
      target.style.borderRadius=br;
      target.style.overflow="hidden";
    }
  }
  function kanvisSyncActiveAvatar(timeSeconds,fps){
    const list=window.__KANVIS_AVATAR_LAYERS__;
    if(!Array.isArray(list)||!list.length)return;
    const av=document.getElementById("avatar-wrap");
    if(!av)return;
    const useFps=Math.max(1,Number(fps)||30);
    const frame=Math.max(0,Math.round((Number(timeSeconds)||0)*useFps));
    let active=null;
    for(let i=0;i<list.length;i++){
      const item=list[i];
      if(!item||item.deleted)continue;
      const st=Number(item.startFrame||0),du=Number(item.durationFrames||1);
      if(frame>=st&&frame<st+du){active=item;break;}
    }
    if(!active)active=list[0];
    if(active)kanvisApplySingleAvatarBox(av,active);
  }
  function kanvisApplyLayerOverride(layer,fps){
    if(!layer||typeof layer.id!=="string")return;
    if(layer.id.indexOf("avatar-")===0){
      return;
    }
    const target=kanvisResolveLayerTarget(layer);
    if(!target)return;
    const clip=target.matches(".clip")?target:target.closest(".clip");
    if(clip&&Number.isFinite(layer.startFrame)&&Number.isFinite(layer.durationFrames)){
      clip.dataset.start=String(layer.startFrame/fps);
      clip.dataset.duration=String(layer.durationFrames/fps);
      if(Number.isFinite(layer.mediaStartFrame))clip.dataset.mediaStart=String(layer.mediaStartFrame/fps);
    }
    const isTimedClip=Boolean(clip)||target.classList.contains("scene")||target.classList.contains("sub-clip");
    target.style.inset="auto";
    target.style.left=layer.x+"px";target.style.top=layer.y+"px";
    target.style.width=layer.width+"px";target.style.height=layer.height+"px";
    if(Math.abs(layer.rotation||0)>0.001){
      target.style.transform="rotate("+layer.rotation+"deg)";
      target.dataset.kanvisRotated="1";
    }else if(target.dataset.kanvisRotated==="1"){
      target.style.transform="";
      delete target.dataset.kanvisRotated;
    }
    target.dataset.kanvisOpacity=String(Number.isFinite(layer.opacity)?layer.opacity:1);
    if(!isTimedClip){
      target.style.opacity=String(layer.opacity);
    }else if(Number.isFinite(layer.opacity)&&layer.opacity<0.999){
      target.style.setProperty("--kanvis-layer-opacity",String(layer.opacity));
    }
    target.style.display=layer.visible?"":"none";
    if(layer.borderRadius){
      const br=typeof layer.borderRadius==="number"?layer.borderRadius+"px":String(layer.borderRadius);
      target.style.borderRadius=br;
      target.style.overflow="hidden";
    }
    if(layer.objectFit){
      const media=target.tagName==="VIDEO"||target.tagName==="IMG"?target:target.querySelector("video,img");
      if(media){media.style.objectFit=String(layer.objectFit);if(layer.objectPosition)media.style.objectPosition=String(layer.objectPosition);}
      target.style.overflow=target.style.overflow||"hidden";
    }else if(layer.objectPosition){
      const media=target.tagName==="VIDEO"||target.tagName==="IMG"?target:target.querySelector("video,img");
      if(media)media.style.objectPosition=String(layer.objectPosition);
    }
    const text=document.querySelector('[data-editable-text="'+kanvisSafeLayerId(layer.id)+'"]')||(layer.id==="layer-subtitle-band"?document.getElementById("subtitle-text"):null)||target;
    if(text&&typeof layer.text==="string"&&text.hasAttribute&&text.hasAttribute("data-editable-text"))kanvisSetEditableText(text,layer.text);
    kanvisApplyMotionSlots(layer);
    kanvisApplyTypography(target,layer);
  }
  function kanvisApplyLayoutOverrides(payload){
    if(!payload||!Array.isArray(payload.layers))return;
    const stage=document.querySelector("[data-composition-id]");
    const fps=Math.max(1,Number(stage&&stage.dataset.fps)||30);
    window.__KANVIS_FPS__=fps;
    const avatars=payload.layers.filter(function(l){return l&&typeof l.id==="string"&&l.id.indexOf("avatar-")===0&&!l.deleted;});
    avatars.sort(function(a,b){return Number(a.startFrame||0)-Number(b.startFrame||0);});
    window.__KANVIS_AVATAR_LAYERS__=avatars;
    payload.layers.forEach(function(layer){kanvisApplyLayerOverride(layer,fps)});
    kanvisSyncActiveAvatar(window.__KANVIS_LAST_SEEK_TIME__||0,fps);
    if(typeof window.__hfSeek==="function"&&Number.isFinite(window.__KANVIS_LAST_SEEK_TIME__)){
      window.__hfSeek(window.__KANVIS_LAST_SEEK_TIME__);
    }
  }

window.__KANVIS_SET_EDITABLE_TEXT__=kanvisSetEditableText;window.__KANVIS_APPLY_LAYOUT_OVERRIDES__=kanvisApplyLayoutOverrides;window.__KANVIS_LAYOUT_OVERRIDES__={"schemaVersion":"1","editRevision":35,"layers":[{"id":"video-avatar-clean","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":0,"durationFrames":1659,"objectFit":"cover"},{"id":"fx-01-text-behind","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":185,"durationFrames":65,"text":"十年之约","motionProps":{"badge":"#01/50|人后大字视差|人物互动","title":"十年之约","subtitle":"A DECADE STORY · EP.01","accentColor":"#ffffff","backgroundOpacity":0,"backdropBlur":6}},{"id":"video-fg-01","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":185,"durationFrames":65,"mediaStartFrame":0,"objectFit":"cover","objectPosition":"50% 50%"},{"id":"fx-02-keyword-tunnel","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":250,"durationFrames":71,"text":"","motionProps":{"badge":"#02/50|关键词隧道|字幕花字","words":"蒸馏|嵌入|Agent|涌现|RAG|提示词|微调|幻觉|token|大模型|推理|上下文|对齐|思维链|多模态|向量库|强化学习|量化|注意力|预训练|评测|MoE","accentColor":"#7c8be0","backgroundOpacity":1}},{"id":"fx-03-photo-wall","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":321,"durationFrames":76,"text":"","motionProps":{"badge":"#03/50|照片墙推轨|素材呈现","img1":"media/wall_case_1.jpg","img2":"media/wall_case_2.jpg","img3":"media/wall_case_3.jpg","item1":"案例一 · 品牌官网","item2":"案例二 · 电商小程序","item3":"案例三 · 数据看板","accentColor":"#38bdf8","backgroundOpacity":1}},{"id":"fx-05-data-focus","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":397,"durationFrames":66,"text":"","motionProps":{"badge":"#05/50|聚焦压暗切换|强调标注","title":"2024 财年 · 分部门经营数据","hint":"通道③ 发光描边 + 其余压暗","columns":"业务板块|营收|同比|毛利率","rows":"云与 AI|412|+38%|61%;智能硬件|268|+9%|24%;广告营销|191|−6%|72%;金融科技|87|+21%|48%","footer":"数据来源：公司 2024 财年年报 · 单位：亿元人民币","accentColor":"#f59e0b","theme":"light"}},{"id":"pip-05-circle","x":63,"y":834,"width":186,"height":186,"rotation":0,"opacity":1,"visible":true,"startFrame":397,"durationFrames":66,"mediaStartFrame":397,"borderRadius":"50%","objectFit":"cover","objectPosition":"50% 22%"},{"id":"fx-06-paper-circle","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":463,"durationFrames":73,"text":"","motionProps":{"badge":"#06/50|手绘圈重点|强调标注","line1":"要求可以再高一点，但对自己","line2":"更松弛一点","accentColor":"#ea580c","theme":"light"}},{"id":"pip-06-card","x":1128,"y":116,"width":680,"height":888,"rotation":0,"opacity":1,"visible":true,"startFrame":463,"durationFrames":73,"mediaStartFrame":463,"borderRadius":"32px","objectFit":"cover","objectPosition":"50% 18%"},{"id":"fx-07-report-highlighter","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":536,"durationFrames":72,"text":"","motionProps":{"badge":"#07/50|荧光笔高亮扫过|强调标注","title":"《2024 年度宏观经济报告》 · 第 42 页","theme":"light","highlightIndex":2,"body":"过去三年，居民部门的储蓄率持续攀升，|消费意愿始终徘徊在低位。报告指出，|真正拖住消费的不是没钱，而是对未来的不确定感。|这一判断与多家机构的调研结论一致，|政策端的回应也在陆续落地。","accentColor":"#fef08a"}},{"id":"fx-08-product-arrow","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":608,"durationFrames":8,"text":"","motionProps":{"badge":"#08/50|手绘圈注箭头|强调标注","title":"「限时特惠」某品牌无线耳机","value":"¥299","oldValue":"¥899","item1":"降噪深度 48dB · 续航 36 小时 · 蓝牙 5.4","subtitle":"* 数据来自实验室理想环境，实际效果因人而异","accentColor":"#ea580c","theme":"light"}},{"id":"fx-09-closeup-badge","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":616,"durationFrames":21,"text":"","motionProps":{"badge":"#13/50|人物缩位让台|人物互动","mode":"badge-only","backgroundOpacity":0}},{"id":"fx-10-rank-card","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":637,"durationFrames":44,"text":"","motionProps":{"badge":"#13/50|人物缩位让台|人物互动","mode":"card","title":"韩国综合股价指数 · 年末收盘","value":"2,398 → 4,062","subtitle":"2020—2025，五年翻了将近一倍","years":"2020|2021|2022|2023|2024|2025","ratios":"0.42|0.55|0.34|0.65|0.85|1.0","theme":"light","accentColor":"#d6d9df"}},{"id":"pip-10-circle","x":80,"y":640,"width":346,"height":346,"rotation":0,"opacity":1,"visible":true,"startFrame":637,"durationFrames":44,"mediaStartFrame":637,"borderRadius":"50%","objectFit":"cover","objectPosition":"50% 22%"},{"id":"fx-11-bar-chart","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":681,"durationFrames":65,"text":"","motionProps":{"badge":"#21/50|柱状增长|数据信息图","title":"数据说话","value":"增长 42%","labels":"1月|2月|3月|4月|5月|6月|7月","theme":"light","barCount":7,"accentColor":"#ea700c"}},{"id":"pip-11-card","x":1128,"y":116,"width":680,"height":888,"rotation":0,"opacity":1,"visible":true,"startFrame":681,"durationFrames":65,"mediaStartFrame":681,"borderRadius":"32px","objectFit":"cover","objectPosition":"50% 18%"},{"id":"fx-12-code-walk","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":746,"durationFrames":65,"text":"","motionProps":{"badge":"#31/50|玻璃代码走读|素材呈现","code":"import { AbsoluteFill } from \"remotion\";\nimport { Typewriter } from \"@/components/remocn\";\n\nexport function Intro() {\n  return (\n    <AbsoluteFill>\n      <Typewriter text=\"Ship it\" />\n    </AbsoluteFill>\n  );\n}","accentColor":"#a78bfa","backgroundOpacity":1}},{"id":"fx-13a-workbench","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":811,"durationFrames":323,"text":"","motionProps":{"image":"media/workbench_clean_a.jpg","mode":"studio","cropBottom":0,"accentColor":"#38bdf8"}},{"id":"fx-13b-autocut","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":1134,"durationFrames":97,"text":"","motionProps":{"image":"media/workbench_clean_autocut.jpg","mode":"autocut","cropBottom":0,"accentColor":"#facc15"}},{"id":"pip-13-workbench","x":1568,"y":836,"width":320,"height":212,"rotation":0,"opacity":1,"visible":true,"startFrame":811,"durationFrames":420,"mediaStartFrame":811,"borderRadius":"16px","objectFit":"cover","objectPosition":"50% 20%"},{"id":"fx-14a-site-behind","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":1231,"durationFrames":68,"text":"","motionProps":{"mode":"behind-text","counter":"1 / 50","title":"人后大字视差","slug":"behind-text-title","tags":"P1 高频|人物互动|能量·中|✓ 含你的实拍透明抠像形象","description":"超大标题 0.6s 从人物身后升起、字距由松收紧，下缘被人物剪影遮住；hold 期间标题与人物各 ±4px 反向极缓漂移，平面画面读出伪 3D 层次","useCase":"开场题眼、章节大标题、结尾点题；vlog 化 / 电影感调性的真人出镜口播（人物层需抠像，无出镜场景不适用）","pacing":"起手延迟 0.4s + 标题升起 0.6s，小字晚 0.35s 跟进；hold 漂移周期 8s 循环，可随口播任意延长","accentColor":"#38bdf8"}},{"id":"pip-14a-site-fg","x":68,"y":156,"width":1112,"height":626,"rotation":0,"opacity":1,"visible":true,"startFrame":1231,"durationFrames":68,"mediaStartFrame":0,"borderRadius":"16px","objectFit":"cover","objectPosition":"50% 35%"},{"id":"fx-14b-site-tunnel","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":1299,"durationFrames":75,"text":"","motionProps":{"mode":"keyword-tunnel","counter":"2 / 50","title":"关键词隧道","slug":"flying-words","tags":"P2 高频|字幕花字|能量·中","description":"深底上 22 个名词按黄金角铺在扁椭圆截面（半径 82~247）上，沿 z 轴从 -1750 匀速飞到 +800 穿过相机平面，越近越往画外散，中心光晕钉住隧道尽头","useCase":"名词科普片的开场底层、片头片尾的信息量垫底、能力清单的动态背景、纵深穿越感的转场垫层；深底专用","pacing":"6.0s（0–0.6 整层淡入 → 匀速两整圈 → 5.5–6.0 整层淡出）；成片时长 = 镜头时长，圈数按时长取整数","accentColor":"#7c8be0"}},{"id":"fx-14c-site-wall","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":true,"startFrame":1374,"durationFrames":69,"text":"","motionProps":{"mode":"photo-wall","counter":"3 / 50","title":"照片墙推轨","slug":"gallery-wall-dolly","tags":"P1 高频|素材呈现|能量·中","description":"三张平级案例 (430×290) 挂在 rotateY -12° 的 3D 墙上，相机全景 z .61 → 逐张推近停靠 z 1.15，其余压暗 .5 + blur 3px → 拉回全景与字同收","useCase":"接下来三个例子一个一个看、作品集 / 案例集巡览、三个方案巡完再拉回比较；口播逐个讲完还要看全貌的段落","pacing":"8.2s（全景 0.8 → 三站各 1.0 + 0.9 → 拉回 1.2 → 退场 0.4）；成片站数与停靠按口播改","accentColor":"#38bdf8"}},{"id":"pip-14-website","x":1568,"y":836,"width":320,"height":212,"rotation":0,"opacity":1,"visible":true,"startFrame":1231,"durationFrames":212,"mediaStartFrame":1231,"borderRadius":"16px","objectFit":"cover","objectPosition":"50% 20%"},{"id":"caption-main","x":360,"y":814,"width":1200,"height":176,"rotation":0,"opacity":1,"visible":true,"startFrame":0,"durationFrames":1659,"textStyle":{"fontFamily":"\"PingFang SC\", \"Microsoft YaHei UI\", \"Noto Sans SC\", sans-serif","fontSize":50,"fontWeight":800,"color":"#ffffff","backgroundColor":"rgba(24, 14, 10, 0.90)","textAlign":"center"}},{"id":"motion-motion-scene-01-a-evidence-focus-mxbdaccs","x":0,"y":0,"width":1920,"height":1080,"rotation":0,"opacity":1,"visible":false,"startFrame":1457,"durationFrames":202,"text":"原片节奏 · 证据聚焦","motionProps":{"text-00":"","text-01":"","text-02":"","text-03":"","text-04":"","text-05":"","text-06":"","text-07":"","text-08":"","text-09":"","text-10":"","text-11":"","overview":"","detail":"","result":"","presenter":"","_sceneId":"01-A:evidence-focus","_layout":"landscape","_sourceVersion":"3.14.1-rc.1","_selection":"classic-performance@1.0.0","_status":"stable","_entryMode":"independent","_requiresPrevious":[],"_requiresNext":[]}}]};kanvisApplyLayoutOverrides(window.__KANVIS_LAYOUT_OVERRIDES__);})();
