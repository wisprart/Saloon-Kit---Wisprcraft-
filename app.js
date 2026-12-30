/* Wisprart Salon Kit: editable salon posters in a local-first PWA. */
(() => {
  'use strict';

  const TEMPLATES = Array.isArray(window.MANE_EDIT_TEMPLATES) ? window.MANE_EDIT_TEMPLATES : [];
  const SHARED_DEFAULTS = window.MANE_EDIT_SHARED_DEFAULTS || { shop:'THE MANE EDIT', footer:'THE MANE EDIT · SALON STUDIO', brandLine:'SALON STUDIO' };
  const STORAGE_KEY = 'the-mane-edit-poster-studio-v1';
  const POSTER_W = 1080;
  const POSTER_H = 1350;
  const SHARED_KEYS = new Set(['shop','footer','brandLine','brandCombined']);
  const DEFAULT_BRAND_PROFILE_ID = 'brand-default';
  const DEFAULT_BRAND_COLOR = '#07332f';
  const DEFAULT_ACCENT_COLOR = '#ff6b35';
  const DEFAULT_THEME_SURFACE = '#f7f0dc';
  const BRAND_THEME_VERSION = 4;
  const LIGHT_POSTER_SURFACE = '#FEFAEB';
  const DARK_POSTER_SURFACE = '#613321';
  const LOGO_FITS = new Set(['contain','cover']);
  const LOGO_SHAPES = new Set(['circle','rounded','square','none']);
  const FONT_WHITELIST = new Set(['Fraunces','DMSans','Caveat','Oswald','Instrument','BebasNeue','Arial']);
  const FIELD_LIMITS = { shop:42, footer:52, brandLine:52, brandCombined:120, eyebrow:40, headline:90, body:240, primary:52, secondary:52, cta:68, number:16 };
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];

  if (!TEMPLATES.length) {
    document.body.innerHTML = '<main style="padding:32px;font:16px sans-serif">Salon poster data did not load. Reopen the Wisprart Salon Kit bundle.</main>';
    return;
  }

  const galleryScreen = $('#gallery-screen');
  const studioScreen = $('#studio-screen');
  const brandScreen = $('#brand-screen');
  const studioLayout = $('.studio-layout');
  const templateGrid = $('#template-grid');
  const filterList = $('#category-filters');
  const searchInput = $('#template-search');
  const canvasViewport = $('#canvas-viewport');
  const canvasSize = $('#canvas-size');
  const canvasWrap = $('#canvas-wrap');
  const toast = $('#toast');
  const toastMessage = $('#toast-message');
  const appModal = $('#app-modal');
  const appModalCard = $('.app-modal-card',appModal);
  const saveIndicator = $('#save-indicator');
  const layerList = $('#layer-list');
  const layerProperties = $('#layer-properties');
  const noSelection = $('#no-selection');
  const layerTextValue = $('#layer-text-value');
  const layerTextLabel = $('#layer-text-label');
  const textProperties = $('#text-properties');
  const styleToggles = $('#style-toggles');
  const imageButtons = $('#image-buttons');
  const selectionOutlineTemplate = document.createElement('template');
  selectionOutlineTemplate.innerHTML = '<div class="selection-outline" hidden aria-hidden="true"><button class="selection-handle move-handle" type="button" data-handle="move" aria-label="Drag to move" title="Move"><svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5"/></svg></button><button class="selection-handle rotate-handle" type="button" data-handle="rotate" aria-label="Drag to rotate" title="Rotate"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.8-4L3 10m0-5v5h5m-4 3a8 8 0 0 0 14.8 4L21 14m0 5v-5h-5"/></svg></button><button class="selection-handle resize-handle" type="button" data-handle="resize" aria-label="Drag to resize" title="Resize"><svg viewBox="0 0 24 24"><path d="M7 17 17 7m-9 0h9v9"/></svg></button></div>';

  let currentTemplateId = TEMPLATES[0].id;
  let currentPoster = null;
  let selectedLayer = null;
  let activeCategory = 'All posters';
  let searchTerm = '';
  let canvasScale = 1;
  let manualZoom = null;
  let interaction = null;
  let pendingImageAction = 'add';
  let pendingLogoScope = 'poster';
  let toastTimer = 0;
  let activeAppDialog = null;
  let modalReturnFocus = null;
  let activeFieldPicker = null;
  const fieldPickerMap = new WeakMap();
  let batchExportCancelled = false;
  let storageAvailable = true;
  let storageNoticeShown = false;
  let deferredInstallPrompt = null;
  let exporting = false;
  let saveTimer = 0;
  let sidebarCollapsed = false;
  let previewCollapsed = false;
  let galleryBuilt = false;
  const posterArtOriginalSources = new WeakMap();
  const posterArtReady = new WeakMap();
  const posterArtVersions = new WeakMap();
  const posterArtTintCache = new Map();
  const ART_SOURCE_PAPER_LUMA=(.2126*254+.7152*250+.0722*235)/255;
  const ART_SOURCE_INK_LUMA=(.2126*97+.7152*51+.0722*33)/255;
  const ART_TINT_CACHE_LIMIT=30;
  const dirtyPosterIds = new Set();

  function safeText(value, max=200) {
    return typeof value === 'string' ? value.slice(0,max) : '';
  }
  function cleanHex(value, fallback=DEFAULT_BRAND_COLOR) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }
  function rgbChannels(value) {
    const hex=cleanHex(value,DEFAULT_BRAND_COLOR).slice(1);
    return [0,2,4].map(offset=>Number.parseInt(hex.slice(offset,offset+2),16));
  }
  function channelsHex(channels) {
    return `#${channels.map(channel=>Math.round(Math.min(255,Math.max(0,channel))).toString(16).padStart(2,'0')).join('')}`;
  }
  function mixHex(from,to,amount) {
    const a=rgbChannels(from),b=rgbChannels(to);
    return channelsHex(a.map((channel,index)=>channel+(b[index]-channel)*amount));
  }
  function deriveThemeSurface(accentColor) {
    const {hue,saturation}=rgbToHsl(cleanHex(accentColor,DEFAULT_ACCENT_COLOR));
    if (saturation<.08) return '#f2f0ec';
    const paperSaturation=Math.min(.34,Math.max(.14,saturation*.58));
    return hslToHex(hue,paperSaturation,.93);
  }
  function effectiveThemeSurface(profile={},template=null) {
    if (profile.surfaceMode==='original' || (profile.themePreset==='original'&&!profile.surfaceColor)) {
      return cleanHex(template?.surfaceColor,DEFAULT_THEME_SURFACE);
    }
    return cleanHex(profile.surfaceColor,deriveThemeSurface(profile.accentColor||profile.brandColor));
  }
  function rgbToHsl(value) {
    const [red,green,blue]=rgbChannels(value).map(channel=>channel/255);
    const maximum=Math.max(red,green,blue),minimum=Math.min(red,green,blue),delta=maximum-minimum;
    let hue=0,saturation=0;
    const lightness=(maximum+minimum)/2;
    if (delta) {
      saturation=delta/(1-Math.abs(2*lightness-1));
      if (maximum===red) hue=((green-blue)/delta)%6;
      else if (maximum===green) hue=(blue-red)/delta+2;
      else hue=(red-green)/delta+4;
      hue=((hue/6)%1+1)%1;
    }
    return {hue,saturation,lightness};
  }
  function hslToHex(hue,saturation,lightness) {
    const hueToChannel=(p,q,t)=>{
      if (t<0) t+=1;
      if (t>1) t-=1;
      if (t<1/6) return p+(q-p)*6*t;
      if (t<1/2) return q;
      if (t<2/3) return p+(q-p)*(2/3-t)*6;
      return p;
    };
    if (!saturation) return channelsHex([lightness*255,lightness*255,lightness*255]);
    const q=lightness<.5?lightness*(1+saturation):lightness+saturation-lightness*saturation;
    const p=2*lightness-q;
    return channelsHex([
      hueToChannel(p,q,hue+1/3)*255,
      hueToChannel(p,q,hue)*255,
      hueToChannel(p,q,hue-1/3)*255
    ]);
  }
  function relativeLuminance(value) {
    const linear=rgbChannels(value).map(channel=>{
      const normalized=channel/255;
      return normalized<=.04045?normalized/12.92:((normalized+.055)/1.055)**2.4;
    });
    return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
  }
  function contrastRatio(foreground,background) {
    const a=relativeLuminance(foreground),b=relativeLuminance(background);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  }
  function readableBrandHex(color,surface) {
    const brand=cleanHex(color,DEFAULT_BRAND_COLOR),background=cleanHex(surface,LIGHT_POSTER_SURFACE);
    if (contrastRatio(brand,background)>=4.5) return brand;
    const black='#000000',white='#FFFFFF';
    const target=contrastRatio(black,background)>=contrastRatio(white,background)?black:white;
    if (contrastRatio(target,background)<4.5) return target;
    let low=0,high=1;
    for (let index=0;index<18;index++) {
      const middle=(low+high)/2;
      if (contrastRatio(mixHex(brand,target,middle),background)>=4.5) high=middle;
      else low=middle;
    }
    return mixHex(brand,target,high);
  }
  function readableArtworkHex(color,surface) {
    const brand=cleanHex(color,DEFAULT_BRAND_COLOR),background=cleanHex(surface,LIGHT_POSTER_SURFACE);
    const preferredContrast=6,minimumContrast=4.5;
    if (contrastRatio(brand,background)>=preferredContrast) return brand;
    const {hue,saturation,lightness}=rgbToHsl(brand);
    const candidatesAt=threshold=>{
      const shadeToward=(endpoint,brighten)=>{
        const endpointHex=hslToHex(hue,saturation,endpoint);
        if (contrastRatio(endpointHex,background)<threshold) return null;
        let low=brighten?lightness:endpoint,high=brighten?endpoint:lightness;
        for (let index=0;index<26;index++) {
          const middle=(low+high)/2,trial=hslToHex(hue,saturation,middle);
          const passes=contrastRatio(trial,background)>=threshold;
          if (brighten) { if (passes) high=middle; else low=middle; }
          else { if (passes) low=middle; else high=middle; }
        }
        let adjusted=brighten?high:low,hex=hslToHex(hue,saturation,adjusted);
        while (contrastRatio(hex,background)<threshold&&adjusted>0&&adjusted<1) {
          adjusted += brighten ? 0.002 : -0.002;
          adjusted=Math.max(0,Math.min(1,adjusted));
          hex=hslToHex(hue,saturation,adjusted);
        }
        return {hex,lightness:adjusted};
      };
      return [shadeToward(0,false),shadeToward(1,true)].filter(Boolean);
    };
    const candidates=candidatesAt(preferredContrast);
    const safeCandidates=candidates.length?candidates:candidatesAt(minimumContrast);
    return safeCandidates.sort((a,b)=>Math.abs(a.lightness-lightness)-Math.abs(b.lightness-lightness))[0]?.hex || (contrastRatio('#000000',background)>=contrastRatio('#FFFFFF',background)?'#000000':'#FFFFFF');
  }
  function finiteNumber(value, fallback, min=-5000, max=5000) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max,Math.max(min,n)) : fallback;
  }
  function safeImageData(value) {
    return typeof value === 'string' && value.length < 5_000_000 && /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(value) ? value : null;
  }

  function isDarkTemplate(template) {
    return Boolean(template?.markup && /class="[^"]*\bdark\b/.test(template.markup));
  }

  function normalizeBrandProfile(input={}) {
    const source=input && typeof input==='object' ? input : {};
    // Palette editing is intentionally disabled: keep every poster on its original colours.
    const brandColor=DEFAULT_BRAND_COLOR;
    const accentColor=DEFAULT_ACCENT_COLOR;
    const surfaceColor=null;
    const themePreset='original';
    const surfaceMode='original';
    return {
      shop:safeText(typeof source.shop==='string'?source.shop:SHARED_DEFAULTS.shop,FIELD_LIMITS.shop),
      footer:safeText(typeof source.footer==='string'?source.footer:SHARED_DEFAULTS.footer,FIELD_LIMITS.footer),
      brandLine:safeText(typeof source.brandLine==='string'?source.brandLine:SHARED_DEFAULTS.brandLine,FIELD_LIMITS.brandLine),
      brandColor,
      accentColor,
      surfaceColor,
      surfaceMode,
      themePreset,
      logo:safeImageData(source.logo),
      logoFit:LOGO_FITS.has(source.logoFit)?source.logoFit:'contain',
      logoShape:LOGO_SHAPES.has(source.logoShape)?source.logoShape:'circle',
      logoBackground:'#fefaeb',
      logoTransparent:true
    };
  }

  function makeInitialState() {
    const fields={};
    const profile=normalizeBrandProfile();
    const posterProfileIds={};
    for (const template of TEMPLATES) { fields[template.id]={...template.defaults}; posterProfileIds[template.id]=DEFAULT_BRAND_PROFILE_ID; }
    return {
      guidelines:{...profile},
      brandProfiles:{[DEFAULT_BRAND_PROFILE_ID]:{...profile}},
      posterProfileIds,
      posterBrandOverrides:{},
      appliedCollectionColor:null,
      brandThemeVersion:BRAND_THEME_VERSION,
      fields,layouts:{},freeText:{},backgrounds:{},artOverrides:{},decorationOverrides:{},qrOverrides:{},customLayers:{}
    };
  }

  function hydrateState() {
    const base=makeInitialState();
    try {
      const raw=localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const saved=JSON.parse(raw);
      if (!saved || typeof saved!=='object') return base;

      // Migrate older shared-brand profile records into the current per-poster format.
      const savedGuidelines=saved.guidelines && typeof saved.guidelines==='object' ? saved.guidelines : saved.shared;
      if (savedGuidelines && typeof savedGuidelines==='object') base.guidelines=normalizeBrandProfile(savedGuidelines);
      if (saved.brandProfiles && typeof saved.brandProfiles==='object' && Object.keys(saved.brandProfiles).length) {
        base.brandProfiles={};
        for (const [id,profile] of Object.entries(saved.brandProfiles).slice(0,40)) {
          if (/^[a-z0-9_-]{1,50}$/i.test(id)) base.brandProfiles[id]=normalizeBrandProfile(profile);
        }
        if (!Object.keys(base.brandProfiles).length) base.brandProfiles[DEFAULT_BRAND_PROFILE_ID]=normalizeBrandProfile();
        if (!base.brandProfiles[DEFAULT_BRAND_PROFILE_ID]) base.brandProfiles[DEFAULT_BRAND_PROFILE_ID]=normalizeBrandProfile();
        for (const template of TEMPLATES) {
          const profileId=saved.posterProfileIds?.[template.id];
          base.posterProfileIds[template.id]=typeof profileId==='string' && base.brandProfiles[profileId] ? profileId : DEFAULT_BRAND_PROFILE_ID;
        }
      } else if (savedGuidelines && typeof savedGuidelines==='object') {
        const migratedId='brand-migrated';
        base.brandProfiles={ [migratedId]:{...base.guidelines} };
        for (const template of TEMPLATES) base.posterProfileIds[template.id]=migratedId;
      }

      for (const template of TEMPLATES) {
        const id=template.id;
        if (saved.posterBrandOverrides?.[id] && typeof saved.posterBrandOverrides[id]==='object') {
          const overrides={};
          for (const key of ['shop','footer','brandLine','brandCombined']) {
            const value=saved.posterBrandOverrides[id][key];
            if (typeof value==='string') overrides[key]=safeText(value,FIELD_LIMITS[key]);
          }
          if (Object.prototype.hasOwnProperty.call(saved.posterBrandOverrides[id],'logo')) {
            const logo=saved.posterBrandOverrides[id].logo;
            overrides.logo=logo===null?null:safeImageData(logo);
          }
          if (Object.keys(overrides).length) base.posterBrandOverrides[id]=overrides;
        }
        for (const key of Object.keys(template.defaults)) {
          const value=saved.fields?.[id]?.[key];
          if (typeof value==='string') base.fields[id][key]=safeText(value,FIELD_LIMITS[key]||240);
        }
        if (saved.layouts?.[id] && typeof saved.layouts[id]==='object') {
          base.layouts[id]={};
          for (const [key,rawProps] of Object.entries(saved.layouts[id]).slice(0,100)) {
            if (!rawProps || typeof rawProps!=='object') continue;
            const props={};
            if ('x' in rawProps) props.x=finiteNumber(rawProps.x,0,-2000,2000);
            if ('y' in rawProps) props.y=finiteNumber(rawProps.y,0,-2000,2000);
            if ('scale' in rawProps) props.scale=finiteNumber(rawProps.scale,1,.15,4);
            if ('width' in rawProps) props.width=finiteNumber(rawProps.width,120,24,1080);
            if ('height' in rawProps) props.height=finiteNumber(rawProps.height,40,24,1350);
            if ('rotate' in rawProps) props.rotate=finiteNumber(rawProps.rotate,0,-180,180);
            if ('opacity' in rawProps) props.opacity=finiteNumber(rawProps.opacity,1,.1,1);
            if (typeof rawProps.visible==='boolean') props.visible=rawProps.visible;
            if ('fontSize' in rawProps) props.fontSize=finiteNumber(rawProps.fontSize,40,8,560);
            if (FONT_WHITELIST.has(rawProps.fontFamily)) props.fontFamily=rawProps.fontFamily;
            if (['left','center','right'].includes(rawProps.textAlign)) props.textAlign=rawProps.textAlign;
            if (['normal','bold','600','700','800','900'].includes(String(rawProps.fontWeight))) props.fontWeight=String(rawProps.fontWeight);
            if (['normal','italic'].includes(rawProps.fontStyle)) props.fontStyle=rawProps.fontStyle;
            if ('zIndex' in rawProps) props.zIndex=finiteNumber(rawProps.zIndex,0,-10,1000);
            if (LOGO_FITS.has(rawProps.logoFit)) props.logoFit=rawProps.logoFit;
            if (LOGO_SHAPES.has(rawProps.logoShape)) props.logoShape=rawProps.logoShape;
            base.layouts[id][key]=props;
          }
        }
        if (saved.freeText?.[id] && typeof saved.freeText[id]==='object') {
          base.freeText[id]={};
          for (const [key,value] of Object.entries(saved.freeText[id]).slice(0,30)) if (typeof value==='string') base.freeText[id][key]=safeText(value,120);
        }
        base.artOverrides[id]=safeImageData(saved.artOverrides?.[id]);
        base.decorationOverrides[id]=safeImageData(saved.decorationOverrides?.[id]);
        base.qrOverrides[id]=safeImageData(saved.qrOverrides?.[id]);
        if (Array.isArray(saved.customLayers?.[id])) {
          base.customLayers[id]=saved.customLayers[id].slice(0,35).map(layer=>{
            if (!layer || typeof layer!=='object' || !/^[a-z0-9_-]{1,50}$/i.test(layer.id||'')) return null;
            const common={
              id:layer.id,name:safeText(layer.name||(layer.type==='image'?'Added image':'Text box'),40),
              type:layer.type==='image'?'image':'text',x:finiteNumber(layer.x,120,-1500,1500),y:finiteNumber(layer.y,160,-1500,1800),
              width:finiteNumber(layer.width,360,24,1080),height:finiteNumber(layer.height,160,24,1350),
              scale:finiteNumber(layer.scale,1,.15,4),rotate:finiteNumber(layer.rotate,0,-180,180),opacity:finiteNumber(layer.opacity,1,.1,1),visible:layer.visible!==false,
              fontFamily:FONT_WHITELIST.has(layer.fontFamily)?layer.fontFamily:'Fraunces',fontSize:finiteNumber(layer.fontSize,54,8,560),color:DEFAULT_BRAND_COLOR,
              textAlign:['left','center','right'].includes(layer.textAlign)?layer.textAlign:'left',fontWeight:['normal','bold','600','700','800','900'].includes(String(layer.fontWeight))?String(layer.fontWeight):'600',fontStyle:layer.fontStyle==='italic'?'italic':'normal'
            };
            if (common.type==='text') common.text=safeText(layer.text||'New text',400);
            else common.src=safeImageData(layer.src);
            return common;
          }).filter(layer=>layer&&(layer.type!=='image'||layer.src));
        }
      }
      // Previous releases filled every poster surface; keep that theme fill only on dark templates.
      if (Number(saved.brandThemeVersion||0)<BRAND_THEME_VERSION) {
        for (const template of TEMPLATES) {
          const id=template.id,background=base.backgrounds[id];
          const profileColor=base.brandProfiles[base.posterProfileIds[id]]?.brandColor;
          const previousTheme=[base.appliedCollectionColor,profileColor].filter(Boolean).some(color=>background?.toLowerCase()===color.toLowerCase());
          if (background && previousTheme && !isDarkTemplate(template)) delete base.backgrounds[id];
        }
      }
      // If a previous build saved a QR while it was mistakenly on Gift Card, carry it over to Book Your Chair.
      const migratedQr=base.qrOverrides['gift-card'];
      if (migratedQr && !base.qrOverrides['book-your-chair']) base.qrOverrides['book-your-chair']=migratedQr;
      delete base.qrOverrides['gift-card'];
      if (base.layouts['gift-card']) delete base.layouts['gift-card'].qr;
      base.brandThemeVersion=BRAND_THEME_VERSION;
      return base;
    } catch (_) {
      storageAvailable=false;
      return base;
    }
  }

  const state=hydrateState();

  function getTemplate(id=currentTemplateId) { return TEMPLATES.find(item => item.id === id) || TEMPLATES[0]; }
  function ensureTemplateState(id) {
    const template=getTemplate(id);
    if (!state.fields[id]) state.fields[id]={...template.defaults};
    else state.fields[id]={...template.defaults,...state.fields[id]};
    if (!state.layouts[id]) state.layouts[id]={};
    if (!state.freeText[id]) state.freeText[id]={};
    if (!state.customLayers[id]) state.customLayers[id]=[];
    if (!state.posterBrandOverrides[id]) state.posterBrandOverrides[id]={};
    if (!state.posterProfileIds[id] || !state.brandProfiles[state.posterProfileIds[id]]) state.posterProfileIds[id]=DEFAULT_BRAND_PROFILE_ID;
  }
  function getPosterBrand(id=currentTemplateId) {
    ensureTemplateState(id);
    const profile=state.brandProfiles[state.posterProfileIds[id]] || normalizeBrandProfile();
    return {...profile,...state.posterBrandOverrides[id]};
  }
  function getPosterLogoStyle(id=currentTemplateId) {
    const brand=getPosterBrand(id);
    const props=state.layouts[id]?.logo || {};
    return {
      logoFit:LOGO_FITS.has(props.logoFit)?props.logoFit:brand.logoFit,
      logoShape:LOGO_SHAPES.has(props.logoShape)?props.logoShape:brand.logoShape,
      logoBackground:'#fefaeb',
      logoTransparent:true
    };
  }
  function getFieldValue(id,key) {
    if (key==='brandCombined') {
      const override=state.posterBrandOverrides[id]?.brandCombined;
      if (typeof override==='string') return override;
      const brand=getPosterBrand(id);
      const name=String(brand.shop||'').trim().replace(/\s+[—–-]$/,'');
      const tagline=String(brand.brandLine||'').trim();
      return [name,tagline].filter(Boolean).join(' — ').slice(0,FIELD_LIMITS.brandCombined);
    }
    if (SHARED_KEYS.has(key)) return getPosterBrand(id)[key] || '';
    ensureTemplateState(id);
    return state.fields[id][key] ?? '';
  }

  function fitManeFieldText(node) {
    if (!node?.classList.contains('mane-field')) return;
    const text=$('.mane-field-text',node);
    if (!text) return;
    // Keep the chosen type size intact. Copy wraps inside its box instead of being squashed.
    node.style.height='auto';
    text.style.transform='none';
    text.style.transformOrigin='top left';
  }
  function setPosterFieldText(node,value) {
    if (node.classList.contains('mane-field')) {
      let text=$('.mane-field-text',node);
      if (!text) { text=document.createElement('span'); text.className='mane-field-text'; node.replaceChildren(text); }
      text.textContent=value; fitManeFieldText(node);
    } else node.textContent=value;
  }

  const APP_SWATCHES=['#2E241F','#613321','#A64B2A','#DF8155','#F0B65D','#FAE8C8','#FEFAEB','#E9DDD0','#CBB99F','#81917A','#5E7262','#48614E','#D5E2C7','#A5C5D5','#708DA4','#C88787','#A1697F','#35203B','#1F2E46','#FFFFFF','#000000'];

  function showToast(message, ms=2800, kind='info') {
    if (toastMessage) toastMessage.textContent=message;
    else toast.textContent=message;
    toast.dataset.kind=kind;
    const icon=$('.toast-icon',toast);
    if (icon) icon.textContent=kind==='error'?'!':kind==='success'?'✓':'•';
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toast.classList.remove('is-visible'),ms);
  }

  function openAppDialog({title,message,kicker='wisprart · Salon Kit',confirmLabel='Continue',cancelLabel='Cancel',danger=false,mode='confirm'}) {
    if (activeAppDialog) return Promise.resolve(false);
    closeFieldPicker();
    return new Promise(resolve=>{
      modalReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
      $('#app-modal-kicker').textContent=kicker;
      $('#app-modal-title').textContent=title;
      $('#app-modal-message').textContent=message;
      const progress=$('#app-modal-progress'),cancel=$('#app-modal-cancel'),confirm=$('#app-modal-confirm');
      progress.hidden=mode!=='progress';
      cancel.hidden=false; cancel.textContent=mode==='progress'?'Cancel export':cancelLabel;
      confirm.hidden=mode==='progress'; confirm.textContent=confirmLabel;
      confirm.classList.toggle('is-danger',Boolean(danger));
      $('#app-modal-progress-label').textContent='Preparing posters';
      $('#app-modal-progress-percent').textContent='0%';
      $('#app-modal-progress-fill').style.width='0%';
      const track=$('#app-modal-progress-track'); track.setAttribute('aria-valuenow','0');
      batchExportCancelled=false;
      activeAppDialog={mode,resolve};
      appModal.hidden=false; document.body.classList.add('has-app-modal');
      requestAnimationFrame(()=>{ (mode==='progress'?cancel:confirm).focus({preventScroll:true}); });
    });
  }

  function closeAppDialog(confirmed=false) {
    if (!activeAppDialog) return;
    const current=activeAppDialog;
    if (current.mode==='progress'&&!confirmed) batchExportCancelled=true;
    activeAppDialog=null; appModal.hidden=true; document.body.classList.remove('has-app-modal');
    const restore=modalReturnFocus; modalReturnFocus=null;
    current.resolve(Boolean(confirmed));
    if (restore?.isConnected&&!restore.disabled) requestAnimationFrame(()=>restore.focus({preventScroll:true}));
  }

  function updateAppDialogProgress(percent,label) {
    const value=Math.min(100,Math.max(0,Math.round(percent)));
    $('#app-modal-progress-label').textContent=label;
    $('#app-modal-progress-percent').textContent=`${value}%`;
    $('#app-modal-progress-fill').style.width=`${value}%`;
    const track=$('#app-modal-progress-track'); track.setAttribute('aria-valuenow',String(value)); track.setAttribute('aria-valuetext',label);
  }

  function showAppDialogReady(title,message,confirmLabel) {
    if (!activeAppDialog) return;
    activeAppDialog.mode='ready';
    $('#app-modal-kicker').textContent='YOUR POSTER SET';
    $('#app-modal-title').textContent=title;
    $('#app-modal-message').textContent=message;
    $('#app-modal-progress').hidden=false;
    $('#app-modal-cancel').hidden=false; $('#app-modal-cancel').textContent='Not now';
    const confirm=$('#app-modal-confirm'); confirm.hidden=false; confirm.textContent=confirmLabel; confirm.classList.remove('is-danger');
    requestAnimationFrame(()=>confirm.focus({preventScroll:true}));
  }

  function setupAppDialogEvents() {
    $('#app-modal-cancel').addEventListener('click',()=>closeAppDialog(false));
    $('#app-modal-confirm').addEventListener('click',()=>closeAppDialog(true));
    appModal.addEventListener('pointerdown',event=>{if(event.target===appModal)closeAppDialog(false);});
    document.addEventListener('keydown',event=>{
      if (!activeAppDialog) return;
      if (event.key==='Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeAppDialog(false); return; }
      if (event.key==='Tab') {
        const focusable=$$('button:not([hidden]):not([disabled])',appModalCard);
        if (!focusable.length) return;
        const first=focusable[0],last=focusable[focusable.length-1];
        if (event.shiftKey&&document.activeElement===first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey&&document.activeElement===last) { event.preventDefault(); first.focus(); }
        return;
      }
      event.stopImmediatePropagation();
    });
  }

  function requestAppConfirmation(title,message,confirmLabel='Continue',danger=false) {
    return openAppDialog({title,message,confirmLabel,danger,mode:'confirm'});
  }

  function labelForControl(control) {
    const label=$$('label[for]').find(item=>item.htmlFor===control.id)||control.closest('label');
    if (!label) return control.getAttribute('aria-label')||'Choose a value';
    const nodes=[...label.childNodes]; const parts=[];
    for (const node of nodes) {
      if (node===control) break;
      if (node.nodeType===Node.TEXT_NODE) parts.push(node.textContent);
      else if (node.nodeType===Node.ELEMENT_NODE&&node.tagName==='SPAN') parts.push(node.textContent);
    }
    return (parts.join(' ').replace(/\\s+/g,' ').trim()||control.getAttribute('aria-label')||label.textContent.trim());
  }

  function placeFieldPopover(picker) {
    const rect=picker.trigger.getBoundingClientRect(),popover=picker.popover;
    const width=Math.min(Math.max(210,rect.width),Math.max(180,innerWidth-24));
    popover.style.width=`${width}px`;
    popover.style.maxHeight=`${Math.max(120,innerHeight-24)}px`;
    const left=Math.min(Math.max(12,rect.left),Math.max(12,innerWidth-width-12));
    const height=Math.min(popover.scrollHeight||240,innerHeight-24);
    const below=innerHeight-rect.bottom,above=rect.top;
    const top=below>=height+8||above<height+8?Math.min(innerHeight-height-12,rect.bottom+8):Math.max(12,rect.top-height-8);
    popover.style.left=`${left}px`; popover.style.top=`${top}px`;
  }

  function closeFieldPicker(restoreFocus=false) {
    if (!activeFieldPicker) return;
    const picker=activeFieldPicker; activeFieldPicker=null;
    picker.popover.hidden=true; picker.trigger.setAttribute('aria-expanded','false');
    if (picker.popover.parentNode!==picker.wrapper) picker.wrapper.appendChild(picker.popover);
    if (restoreFocus) picker.trigger.focus({preventScroll:true});
  }

  function openFieldPicker(picker,focusFirst=false) {
    if (activeFieldPicker?.trigger===picker.trigger) { closeFieldPicker(); return; }
    closeFieldPicker(); activeFieldPicker=picker;
    document.body.appendChild(picker.popover);
    picker.popover.hidden=false; picker.trigger.setAttribute('aria-expanded','true');
    placeFieldPopover(picker);
    if (focusFirst&&picker.type==='select') requestAnimationFrame(()=>($$('.app-picker-option',picker.popover).find(option=>option.getAttribute('aria-selected')==='true')||$('.app-picker-option',picker.popover))?.focus({preventScroll:true}));
    else if (focusFirst) requestAnimationFrame(()=>picker.hexInput.focus({preventScroll:true}));
  }

  function syncFieldPicker(control) {
    const picker=fieldPickerMap.get(control); if (!picker) return;
    if (picker.type==='select') {
      const option=control.selectedOptions[0];
      const value=option?.textContent.trim()||'';
      picker.valueLabel.textContent=value;
      picker.trigger.setAttribute('aria-label',`${picker.label}: ${value}`);
      picker.options.forEach(button=>{
        const selected=button.dataset.pickerValue===control.value;
        button.setAttribute('aria-selected',String(selected)); button.classList.toggle('is-selected',selected);
      });
      return;
    }
    const value=cleanHex(control.value,'#613321');
    picker.chip.style.backgroundColor=value;
    picker.valueLabel.textContent=value.toUpperCase();
    picker.trigger.setAttribute('aria-label',`${picker.label}: ${value.toUpperCase()}`);
    picker.trigger.title=`${picker.label}: ${value.toUpperCase()}`;
    if (document.activeElement!==picker.hexInput) picker.hexInput.value=value.toUpperCase();
    picker.swatches.forEach(button=>{
      const selected=button.dataset.color.toLowerCase()===value.toLowerCase();
      button.classList.toggle('is-selected',selected); button.setAttribute('aria-pressed',String(selected));
    });
  }

  function makePickerArrow() {
    const arrow=document.createElement('span'); arrow.className='app-picker-chevron'; arrow.setAttribute('aria-hidden','true');
    arrow.innerHTML='<svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg>'; return arrow;
  }

  function setupSelectPicker(control) {
    if (fieldPickerMap.has(control)) return;
    const label=labelForControl(control),wrapper=document.createElement('span'); wrapper.className='app-field-picker app-select-picker';
    control.parentNode.insertBefore(wrapper,control); wrapper.appendChild(control);
    control.classList.add('native-picker-source'); control.tabIndex=-1; control.setAttribute('aria-hidden','true');
    const trigger=document.createElement('button'); trigger.type='button'; trigger.id=`${control.id}-picker-trigger`; trigger.className='app-picker-trigger'; trigger.setAttribute('aria-haspopup','listbox'); trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls',`${control.id}-options`); trigger.setAttribute('aria-label',label);
    const sourceLabel=$$('label[for]').find(item=>item.htmlFor===control.id); if (sourceLabel) sourceLabel.htmlFor=trigger.id;
    const valueLabel=document.createElement('span'); valueLabel.className='app-picker-value'; trigger.append(valueLabel,makePickerArrow());
    const popover=document.createElement('div'); popover.className='app-picker-popover app-select-popover'; popover.id=`${control.id}-options`; popover.setAttribute('role','listbox'); popover.setAttribute('aria-label',label); popover.hidden=true;
    const options=[];
    for (const option of control.options) {
      const item=document.createElement('button'); item.type='button'; item.className='app-picker-option'; item.dataset.pickerValue=option.value; item.textContent=option.textContent.trim(); item.setAttribute('role','option'); item.setAttribute('aria-selected',String(option.value===control.value));
      if (option.disabled) item.disabled=true;
      item.addEventListener('click',()=>{
        control.value=option.value; control.dispatchEvent(new Event('change',{bubbles:true})); syncFieldPicker(control); closeFieldPicker(true);
      });
      options.push(item); popover.appendChild(item);
    }
    const picker={type:'select',control,label,wrapper,trigger,popover,valueLabel,options};
    fieldPickerMap.set(control,picker);
    trigger.addEventListener('click',()=>openFieldPicker(picker,false));
    trigger.addEventListener('keydown',event=>{
      if (['ArrowDown','ArrowUp','Enter',' '].includes(event.key)) { event.preventDefault(); if (!activeFieldPicker) openFieldPicker(picker,true); }
    });
    wrapper.append(trigger,popover); syncFieldPicker(control);
  }

  function setupColorPicker(control) {
    if (fieldPickerMap.has(control)) return;
    const label=labelForControl(control),wrapper=document.createElement('span'); wrapper.className='app-field-picker app-color-picker';
    control.parentNode.insertBefore(wrapper,control); wrapper.appendChild(control);
    control.classList.add('native-picker-source'); control.tabIndex=-1; control.setAttribute('aria-hidden','true');
    const trigger=document.createElement('button'); trigger.type='button'; trigger.id=`${control.id}-picker-trigger`; trigger.className='app-color-trigger'; trigger.setAttribute('aria-haspopup','dialog'); trigger.setAttribute('aria-expanded','false'); trigger.setAttribute('aria-controls',`${control.id}-picker-options`); trigger.setAttribute('aria-label',label);
    const sourceLabel=$$('label[for]').find(item=>item.htmlFor===control.id); if (sourceLabel) sourceLabel.htmlFor=trigger.id;
    const chip=document.createElement('span'); chip.className='app-color-chip';
    const valueLabel=document.createElement('span'); valueLabel.className='app-color-value';
    trigger.append(chip,valueLabel,makePickerArrow());
    const popover=document.createElement('div'); popover.className='app-picker-popover app-color-popover'; popover.id=`${control.id}-picker-options`; popover.setAttribute('role','group'); popover.setAttribute('aria-label',`${label} picker`); popover.hidden=true;
    const palette=document.createElement('div'); palette.className='app-color-palette'; palette.setAttribute('role','group'); palette.setAttribute('aria-label','Quick colour choices');
    const swatches=[];
    for (const color of APP_SWATCHES) {
      const item=document.createElement('button'); item.type='button'; item.className='app-color-swatch'; item.dataset.color=color; item.style.backgroundColor=color; item.setAttribute('aria-label',color); item.setAttribute('aria-pressed','false'); item.title=color;
      item.addEventListener('click',()=>applyColor(color)); swatches.push(item); palette.appendChild(item);
    }
    const footer=document.createElement('div'); footer.className='app-color-footer';
    const hexLabel=document.createElement('label'); hexLabel.className='app-color-hex-label'; hexLabel.textContent='HEX';
    const hexInput=document.createElement('input'); hexInput.type='text'; hexInput.className='app-color-hex-input'; hexInput.value=cleanHex(control.value).toUpperCase(); hexInput.maxLength=7; hexInput.autocomplete='off'; hexInput.spellcheck=false; hexInput.setAttribute('aria-label',`${label} hex value`); hexInput.placeholder='#613321'; hexInput.inputMode='text'; hexLabel.appendChild(hexInput);
    const done=document.createElement('button'); done.type='button'; done.className='app-color-done'; done.textContent='Done';
    footer.append(hexLabel,done); popover.append(palette,footer);
    const picker={type:'color',control,label,wrapper,trigger,popover,chip,valueLabel,hexInput,swatches};
    fieldPickerMap.set(control,picker);
    function applyColor(value) {
      const color=cleanHex(value,'');
      if (!color) { showToast('Enter a six-digit HEX colour, such as #613321.',4000,'error'); hexInput.focus(); return; }
      control.value=color; control.dispatchEvent(new Event('input',{bubbles:true})); syncFieldPicker(control); closeFieldPicker(true);
    }
    trigger.addEventListener('click',()=>openFieldPicker(picker,false));
    trigger.addEventListener('keydown',event=>{
      if (['ArrowDown','ArrowUp','Enter',' '].includes(event.key)) { event.preventDefault(); if (!activeFieldPicker) openFieldPicker(picker,true); }
    });
    hexInput.addEventListener('input',()=>{
      if (/^#[0-9a-f]{6}$/i.test(hexInput.value)) { control.value=hexInput.value; control.dispatchEvent(new Event('input',{bubbles:true})); syncFieldPicker(control); }
    });
    hexInput.addEventListener('keydown',event=>{
      if (event.key==='Enter') { event.preventDefault(); applyColor(hexInput.value); }
      if (event.key==='Escape') { event.preventDefault(); event.stopPropagation(); closeFieldPicker(true); }
    });
    done.addEventListener('click',()=>applyColor(hexInput.value));
    wrapper.append(trigger,popover); syncFieldPicker(control);
  }

  function setupAppFieldPickers() {
    $$('select.select-input').forEach(setupSelectPicker);
    $$('input[type="color"]').forEach(setupColorPicker);
    document.addEventListener('pointerdown',event=>{
      if (activeFieldPicker&&!activeFieldPicker.wrapper.contains(event.target)&&!activeFieldPicker.popover.contains(event.target)) closeFieldPicker();
    },true);
    document.addEventListener('focusin',event=>{
      if (activeFieldPicker&&!activeFieldPicker.wrapper.contains(event.target)&&!activeFieldPicker.popover.contains(event.target)) closeFieldPicker();
    },true);
    document.addEventListener('keydown',event=>{
      if (!activeFieldPicker||activeAppDialog) return;
      const picker=activeFieldPicker;
      if (event.key==='Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeFieldPicker(true); return; }
      if (picker.type==='select'&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        const enabled=picker.options.filter(option=>!option.disabled); if (!enabled.length) return;
        const current=enabled.indexOf(document.activeElement); let next=current;
        if (event.key==='ArrowDown') next=(current+1+enabled.length)%enabled.length;
        if (event.key==='ArrowUp') next=(current-1+enabled.length)%enabled.length;
        if (event.key==='Home') next=0; if (event.key==='End') next=enabled.length-1;
        event.preventDefault(); event.stopImmediatePropagation(); enabled[next].focus();
      }
    });
    window.addEventListener('resize',()=>closeFieldPicker());
    window.addEventListener('scroll',()=>{if(activeFieldPicker)placeFieldPopover(activeFieldPicker);},true);
  }

  function syncAppFieldPickers() { $$('select.select-input,input[type="color"]').forEach(syncFieldPicker); }

  function setSaveLabel(text) {
    const label = saveIndicator.querySelector('span');
    if (label) label.textContent = text;
  }
  function persistState() {
    if (!storageAvailable) { setSaveLabel('Edits stay in this tab'); return; }
    try {
      localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
      setSaveLabel('Saved on this device');
    } catch (_) {
      try {
        const reduced=JSON.parse(JSON.stringify(state));
        reduced.guidelines.logo=null;
        Object.values(reduced.brandProfiles||{}).forEach(profile=>profile.logo=null);
        Object.values(reduced.posterBrandOverrides||{}).forEach(brand=>{ delete brand.logo; });
        reduced.artOverrides={};
        for (const id of Object.keys(reduced.customLayers||{})) reduced.customLayers[id]=reduced.customLayers[id].filter(layer=>layer.type!=='image');
        localStorage.setItem(STORAGE_KEY,JSON.stringify(reduced));
        setSaveLabel('Text and layout saved');
        if (!storageNoticeShown) { showToast('Storage is full; text and layout were saved, but uploaded images stay in this tab.'); storageNoticeShown=true; }
      } catch (_) {
        storageAvailable=false;
        setSaveLabel('Edits stay in this tab');
        if (!storageNoticeShown) { showToast('This browser cannot save locally. Your edits still work in this tab.'); storageNoticeShown=true; }
      }
    }
  }
  function flushSaveState() {
    clearTimeout(saveTimer); saveTimer=0; persistState();
  }
  function saveState(immediate=false) {
    if (!studioScreen.hidden && currentTemplateId) dirtyPosterIds.add(currentTemplateId);
    if (!storageAvailable) { setSaveLabel('Edits stay in this tab'); return; }
    clearTimeout(saveTimer);
    if (immediate) { persistState(); return; }
    setSaveLabel('Saving…');
    saveTimer=setTimeout(()=>{ saveTimer=0; persistState(); },220);
  }

  function createPosterNode(template, thumbnail=false) {
    const fragment = document.createElement('template');
    fragment.innerHTML = template.markup;
    const poster = fragment.content.firstElementChild;
    if (!poster) return document.createElement('div');
    const sourceArt=poster.querySelector('.art img');
    if (thumbnail && sourceArt && template.thumbnailSrc && !state.artOverrides[template.id]) sourceArt.src=template.thumbnailSrc;
    poster.dataset.templateId = template.id;
    poster.classList.add('poster-runtime');
    const surface=document.createElement('div');
    surface.className='poster-surface-layer';
    surface.dataset.layerKey='background';
    surface.dataset.layerType='background';
    surface.dataset.layerLabel='Poster background';
    surface.dataset.surfaceOwner=template.id;
    surface.setAttribute('aria-hidden','true');
    poster.prepend(surface);
    if (thumbnail) {
      poster.classList.add('poster-thumbnail');
      poster.querySelectorAll('img').forEach(img=>{ img.loading='lazy'; img.decoding='async'; });
    }
    decorateLayers(poster,template,thumbnail);
    applyPosterState(poster,template);
    renderCustomLayers(poster,template.id,thumbnail);
    applyLayoutToPoster(poster,template.id);
    if (!thumbnail) {
      const overlay = selectionOutlineTemplate.content.firstElementChild.cloneNode(true);
      poster.appendChild(overlay);
      wireSelectionHandles(overlay);
      wirePosterEvents(poster,template);
    } else {
      poster.querySelectorAll('[contenteditable="true"]').forEach(el => el.setAttribute('contenteditable','false'));
      poster.querySelectorAll('button').forEach(button => { button.disabled=true; button.tabIndex=-1; });
      poster.style.pointerEvents='none';
    }
    return poster;
  }

  function layerLabel(field,template) {
    const shared = { shop:'Salon name', footer:'Brand signature', brandLine:'Salon tagline', brandCombined:'Salon identity', number:'Poster marker' };
    return shared[field] || template.labels?.[field] || field;
  }
  function decorateLayers(poster,template,thumbnail=false) {
    poster.querySelectorAll('[data-field]').forEach(node => {
      const field = node.dataset.field;
      node.dataset.layerKey = `field:${field}`;
      node.dataset.layerType = 'text';
      node.dataset.layerLabel = layerLabel(field,template);
      node.setAttribute('contenteditable',thumbnail ? 'false' : 'true');
      node.setAttribute('spellcheck','false');
      node.tabIndex = thumbnail ? -1 : 0;
      if (node.classList.contains('mane-field')) {
        const minHeight=parseFloat(node.style.minHeight)||parseFloat(node.style.height)||30;
        node.style.minHeight=`${minHeight}px`;
        node.style.height='auto';
        node.dataset.initialWidth=String(parseFloat(node.style.width)||120);
        node.dataset.initialHeight=String(minHeight);
      }
    });
    const art = poster.querySelector('.art');
    if (art) { art.dataset.layerKey='art'; art.dataset.layerType='image'; art.dataset.layerLabel=poster.classList.contains('mane-poster')?'Artwork · movable':'Central illustration'; art.dataset.artworkId=template.id; art.tabIndex=thumbnail ? -1 : 0; }
    const decoration=poster.querySelector('.mane-decoration');
    if (decoration) { decoration.dataset.layerKey='decoration'; decoration.dataset.layerType='image'; decoration.dataset.layerLabel='Card illustration · movable'; decoration.dataset.artworkId=`${template.id}-decoration`; decoration.tabIndex=thumbnail?-1:0; }
    const qrImage=poster.querySelector('.poster-qr-slot');
    if (qrImage) { qrImage.dataset.layerKey='qr'; qrImage.dataset.layerType='image'; qrImage.dataset.layerLabel='QR code · replaceable'; qrImage.dataset.artworkId=`${template.id}-qr`; qrImage.tabIndex=thumbnail?-1:0; }
    const logo = poster.querySelector('.logo');
    if (logo) { logo.dataset.layerKey='logo'; logo.dataset.layerType='logo'; logo.dataset.layerLabel='Salon logo'; logo.type='button'; logo.setAttribute('aria-label','Select logo layer. Use controls to replace, fit, and resize it.'); logo.title='Select logo to edit'; }
    poster.querySelectorAll('.ornament').forEach((node,index) => {
      const key=`ornament-${index+1}`;
      node.dataset.layerKey=key; node.dataset.layerType='text'; node.dataset.layerLabel=`Accent mark ${index+1}`;
      node.setAttribute('contenteditable',thumbnail ? 'false' : 'true'); node.setAttribute('spellcheck','false'); node.tabIndex=thumbnail ? -1 : 0;
    });
    const underline = poster.querySelector('.underline');
    if (underline) { underline.dataset.layerKey='underline'; underline.dataset.layerType='shape'; underline.dataset.layerLabel='Hand-drawn underline'; underline.tabIndex=thumbnail ? -1 : 0; }
    const checker = poster.querySelector('.checker');
    if (checker) { checker.dataset.layerKey='corner-pattern'; checker.dataset.layerType='shape'; checker.dataset.layerLabel='Corner pattern'; checker.tabIndex=thumbnail ? -1 : 0; }
  }

  function applyPosterState(poster,template) {
    const id = template.id;
    ensureTemplateState(id);
    poster.querySelectorAll('[data-field]').forEach(node => {
      setPosterFieldText(node,getFieldValue(id,node.dataset.field));
    });
    const artImage = poster.querySelector('.art img');
    if (artImage && state.artOverrides[id]) artImage.src = state.artOverrides[id];
    const decorationImage=poster.querySelector('.mane-decoration');
    if (decorationImage && state.decorationOverrides[id]) decorationImage.src=state.decorationOverrides[id];
    const qrImage=poster.querySelector('.poster-qr-slot');
    if (qrImage && state.qrOverrides[id]) qrImage.src=state.qrOverrides[id];
    for (const node of poster.querySelectorAll('.ornament[data-layer-key]')) {
      const override = state.freeText[id]?.[node.dataset.layerKey];
      if (typeof override === 'string') node.textContent=override;
    }
    const logoButton=poster.querySelector('.logo');
    if (logoButton) syncLogoNode(logoButton,id);
    applyPosterBrandColor(poster,id);
  }

  function posterArtworkTintKey(id,color) { return `${id}|${color.toLowerCase()}`; }
  function cachePosterArtworkTint(key,dataUrl) {
    posterArtTintCache.delete(key); posterArtTintCache.set(key,dataUrl);
    while (posterArtTintCache.size>ART_TINT_CACHE_LIMIT) posterArtTintCache.delete(posterArtTintCache.keys().next().value);
  }
  function waitForImageLoad(image) {
    if (image.complete) return Promise.resolve(image.naturalWidth>0?image:null);
    return new Promise(resolve=>{
      const finish=()=>resolve(image.naturalWidth>0?image:null);
      image.addEventListener('load',finish,{once:true});
      image.addEventListener('error',finish,{once:true});
    });
  }
  function decodePosterArtSource(src) {
    return new Promise((resolve,reject)=>{
      const source=new Image(); source.decoding='async';
      source.onload=()=>resolve(source); source.onerror=()=>reject(new Error('Poster illustration could not be decoded.'));
      source.src=src;
      if (source.complete&&source.naturalWidth>0) resolve(source);
    });
  }
  function makePosterArtworkTint(source,color) {
    const width=source.naturalWidth,height=source.naturalHeight;
    if (!width||!height||width*height>8_000_000) return null;
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if (!context) return null;
    try {
      context.drawImage(source,0,0,width,height);
      const imageData=context.getImageData(0,0,width,height),pixels=imageData.data;
      let visiblePixels=0,tonalPixels=0;
      for (let index=0;index<pixels.length;index+=4) {
        if (pixels[index+3]<8) continue;
        visiblePixels++;
        const lightness=(.2126*pixels[index]+.7152*pixels[index+1]+.0722*pixels[index+2])/255;
        if (lightness<ART_SOURCE_PAPER_LUMA-.12) tonalPixels++;
      }
      const useTonalDetail=tonalPixels>Math.max(24,visiblePixels*.003);
      const [red,green,blue]=rgbChannels(color),range=ART_SOURCE_PAPER_LUMA-ART_SOURCE_INK_LUMA;
      for (let index=0;index<pixels.length;index+=4) {
        const originalAlpha=pixels[index+3]/255;
        const sourceLightness=(.2126*pixels[index]+.7152*pixels[index+1]+.0722*pixels[index+2])/255;
        const tonalWeight=useTonalDetail?Math.max(0,Math.min(1,(ART_SOURCE_PAPER_LUMA-sourceLightness)/range)):1;
        const opacity=Math.pow(Math.max(0,Math.min(1,originalAlpha*tonalWeight)),.88);
        pixels[index]=red; pixels[index+1]=green; pixels[index+2]=blue; pixels[index+3]=Math.round(opacity*255);
      }
      context.putImageData(imageData,0,0);
      const output=canvas.toDataURL('image/png'); canvas.width=canvas.height=0;
      return output;
    } catch (_) { canvas.width=canvas.height=0; return null; }
  }
  async function assignPosterArtworkTint(image,dataUrl,version) {
    if (posterArtVersions.get(image)!==version) return;
    if (image.getAttribute('src')!==dataUrl) {
      image.src=dataUrl;
      if (typeof image.decode==='function') await image.decode().catch(()=>{});
      else await waitForImageLoad(image);
    }
  }
  function getPosterSurfaceColor(id,poster=null) {
    const template=getTemplate(id);
    const dark=poster?.classList.contains('dark')||isDarkTemplate(template);
    const defaultSurface=template.surfaceColor||(dark?DARK_POSTER_SURFACE:LIGHT_POSTER_SURFACE);
    return cleanHex(defaultSurface,DEFAULT_THEME_SURFACE);
  }
  function applyPosterArtworkTone(poster,id,color) {
    // Artwork and any separate illustrations keep their authored colours in the text-only mode.
    const image=poster.querySelector('.art img');
    if (image) {
      image.style.removeProperty('filter');
      posterArtReady.set(image,Promise.resolve());
    }
    poster.querySelectorAll('.mane-decoration').forEach(node=>node.style.removeProperty('filter'));
  }

  function applyPosterBrandColor(poster,id=poster?.dataset.templateId) {
    if (!poster || !id) return;
    const brandColor=DEFAULT_BRAND_COLOR;
    const accentColor=DEFAULT_ACCENT_COLOR;
    const surface=getPosterSurfaceColor(id,poster);
    const contrastInk=readableBrandHex(brandColor,surface);
    const surfaceLayer=$('.poster-surface-layer',poster);
    if (surfaceLayer) surfaceLayer.style.backgroundColor=surface;
    poster.style.backgroundColor='transparent';
    poster.style.setProperty('--poster-paper',surface);
    poster.style.setProperty('--poster-brand-color',brandColor);
    poster.style.setProperty('--poster-brand-surface',surface);
    poster.style.setProperty('--poster-brand-ink',contrastInk);
    poster.style.setProperty('--poster-brand-light-ink',readableBrandHex(brandColor,LIGHT_POSTER_SURFACE));
    poster.style.setProperty('--poster-brand-dark-ink',readableBrandHex(brandColor,brandColor));
    poster.style.setProperty('--poster-brand-fill',contrastInk);
    poster.style.setProperty('--poster-accent',accentColor);
    applyPosterArtworkTone(poster,id,poster.classList.contains('mane-poster')?accentColor:artworkInk);
  }

  function refreshPosterBrandColors(id=null) {
    $$('.poster[data-template-id]').forEach(poster=>{
      if (!id||poster.dataset.templateId===id) applyPosterBrandColor(poster,poster.dataset.templateId);
    });
  }

  function applyLogoAppearance(button,id) {
    if (!button) return;
    const style=getPosterLogoStyle(id);
    button.classList.remove('logo-shape-circle','logo-shape-rounded','logo-shape-square','logo-shape-none');
    button.classList.add(`logo-shape-${style.logoShape}`);
    button.style.backgroundColor=style.logoTransparent?'transparent':style.logoBackground;
    const image=button.querySelector('img');
    if (image) { image.style.objectFit=style.logoFit; image.style.borderRadius='inherit'; }
  }

  function syncLogoNode(button,id) {
    const brand=getPosterBrand(id);
    let image=button.querySelector('img');
    if (brand.logo) {
      if (!image) { image=document.createElement('img'); image.alt='Uploaded salon logo'; button.appendChild(image); }
      if (image.src!==brand.logo) image.src=brand.logo;
      image.hidden=false; button.classList.add('has-image');
    } else {
      image?.remove(); button.classList.remove('has-image');
    }
    applyLogoAppearance(button,id);
  }

  function renderPosterLogos(id=null) {
    $$('.poster[data-template-id] .logo').forEach(button=>{
      const posterId=button.closest('.poster')?.dataset.templateId;
      if (!id || posterId===id) syncLogoNode(button,posterId);
    });
  }

  function renderCustomLayers(poster,id,thumbnail=false) {
    for (const layer of state.customLayers[id] || []) {
      let node;
      if (layer.type === 'image') {
        if (!layer.src) continue;
        node=document.createElement('img'); node.src=layer.src; node.alt=layer.name || 'Added poster image'; node.draggable=false;
      } else {
        node=document.createElement('div'); node.textContent=layer.text || 'New text'; node.setAttribute('contenteditable',thumbnail ? 'false' : 'true'); node.setAttribute('spellcheck','false');
      }
      node.classList.add('custom-poster-layer',layer.type === 'image' ? 'custom-image-layer' : 'custom-text-layer');
      node.dataset.layerKey=`custom:${layer.id}`; node.dataset.layerType=layer.type; node.dataset.layerLabel=layer.name || (layer.type === 'image' ? 'Added image' : 'Text box');
      if (layer.type==='image') node.dataset.artworkId=`${id}:${layer.id}`;
      node.style.position='absolute'; node.style.left=`${layer.x}px`; node.style.top=`${layer.y}px`; node.style.width=`${layer.width}px`; node.style.height=`${layer.height}px`;
      node.style.opacity=String(layer.opacity ?? 1); node.style.visibility=layer.visible === false ? 'hidden' : 'visible';
      node.style.translate=`${layer.offsetX || 0}px ${layer.offsetY || 0}px`;
      node.style.scale=String(layer.scale || 1); node.style.rotate=`${layer.rotate || 0}deg`;
      node.style.zIndex=String(layer.zIndex ?? 15);
      if (layer.type === 'image') { node.style.objectFit='contain'; node.style.border='1px dashed transparent'; }
      else {
        node.style.fontFamily=layer.fontFamily || 'Fraunces'; node.style.fontSize=`${layer.fontSize || 54}px`; node.style.fontWeight=layer.fontWeight || '600'; node.style.fontStyle=layer.fontStyle || 'normal'; node.style.color=DEFAULT_BRAND_COLOR; node.style.textAlign=layer.textAlign || 'left'; node.style.whiteSpace='pre-wrap'; node.style.lineHeight='1.15'; node.style.outline='none';
      }
      node.tabIndex=thumbnail ? -1 : 0;
      poster.appendChild(node);
    }
  }

  function applyLayerBoxSize(node,props) {
    if (!node || !props) return;
    if (props.width!==undefined) node.style.width=`${finiteNumber(props.width,120,24,1080)}px`;
    if (props.height!==undefined) {
      const height=finiteNumber(props.height,40,24,1350);
      if (node.classList.contains('mane-field') || node.classList.contains('custom-text-layer')) {
        node.style.minHeight=`${height}px`;
        node.style.height='auto';
      } else node.style.height=`${height}px`;
    }
  }

  function applyLayoutToPoster(poster,id) {
    const layout=state.layouts[id] || {};
    poster.querySelectorAll('[data-layer-key]').forEach(node => {
      const key=node.dataset.layerKey;
      if (key === 'background') return;
      const props=layout[key];
      if (!props) return;
      applyLayerBoxSize(node,props);
      if (props.x !== undefined || props.y !== undefined) node.style.translate=`${props.x || 0}px ${props.y || 0}px`;
      if (props.scale !== undefined) node.style.scale=String(props.scale);
      if (props.rotate !== undefined) node.style.rotate=`${props.rotate}deg`;
      if (props.opacity !== undefined) node.style.opacity=String(props.opacity);
      if (props.visible !== undefined) node.style.visibility=props.visible ? 'visible' : 'hidden';
      if (props.zIndex !== undefined) getStackOwner(node).style.zIndex=String(props.zIndex);
      if (props.fontSize !== undefined) node.style.fontSize=`${props.fontSize}px`;
      if (props.fontFamily) node.style.fontFamily=props.fontFamily;
      if (props.textAlign) node.style.textAlign=props.textAlign;
      if (props.fontWeight) node.style.fontWeight=props.fontWeight;
      if (props.fontStyle) node.style.fontStyle=props.fontStyle;
      if (key==='logo') applyLogoAppearance(node,id);
      if (node.classList.contains('mane-field')) fitManeFieldText(node);
    });
  }

  function buildGallery() {
    templateGrid.replaceChildren();
    const categories=['All posters',...new Set(TEMPLATES.map(t=>t.category))];
    filterList.replaceChildren();
    categories.forEach((category,index) => {
      const button=document.createElement('button'); button.type='button'; button.className='filter-chip'; button.dataset.category=category;
      button.setAttribute('aria-pressed',String(category === activeCategory)); button.textContent=category;
      if (category === activeCategory) button.classList.add('is-active');
      filterList.appendChild(button);
    });
    for (const template of TEMPLATES) {
      const card=document.createElement('article'); card.className='template-card'; card.dataset.templateCard=template.id; card.dataset.category=template.category;
      card.dataset.search=`${template.title} ${template.category} ${template.description}`.toLocaleLowerCase();
      const preview=document.createElement('div'); preview.className='template-card-button'; preview.dataset.openTemplate=template.id; preview.tabIndex=0; preview.setAttribute('role','button'); preview.setAttribute('aria-label',`Open ${template.title}`);
      const artFrame=document.createElement('div'); artFrame.className='gallery-art';
      artFrame.appendChild(createPosterNode(template,true));
      preview.appendChild(artFrame);
      const meta=document.createElement('div'); meta.className='template-meta';
      const title=document.createElement('strong'); title.textContent=template.title;
      const category=document.createElement('span'); category.textContent=template.category;
      meta.append(title,category);
      const description=document.createElement('span'); description.className='template-description'; description.textContent=template.description;
      preview.append(meta,description);
      const footer=document.createElement('div'); footer.className='template-card-footer';
      const note=document.createElement('span'); note.innerHTML='<i aria-hidden="true"></i> Editable · 4:5 portrait';
      const use=document.createElement('button'); use.type='button'; use.className='use-poster'; use.dataset.openTemplate=template.id; use.innerHTML='Open poster <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg>';
      footer.append(note,use);
      card.append(preview,footer); templateGrid.appendChild(card);
    }
    galleryBuilt=true;
    dirtyPosterIds.clear();
    fitThumbnails();
    filterGallery();
  }

  function fitThumbnailFrame(frame) {
    const poster=$('.poster',frame); if (!poster) return;
    const scale=frame.getBoundingClientRect().width/POSTER_W;
    if (scale>0) poster.style.transform=`scale(${scale})`;
  }
  function fitThumbnails() { $$('.gallery-art').forEach(fitThumbnailFrame); }
  function refreshGalleryCard(id) {
    const template=TEMPLATES.find(item=>item.id===id);
    const frame=templateGrid.querySelector(`.template-card[data-template-card="${id}"] .gallery-art`);
    if (!template || !frame) return;
    frame.replaceChildren(createPosterNode(template,true));
    fitThumbnailFrame(frame);
  }

  function filterGallery() {
    const query=searchTerm.trim().toLocaleLowerCase();
    let visible=0;
    $$('.template-card',templateGrid).forEach(card => {
      const matchCategory=activeCategory === 'All posters' || card.dataset.category === activeCategory;
      const matchText=!query || card.dataset.search.includes(query);
      card.hidden=!(matchCategory && matchText); if (!card.hidden) visible++;
    });
    $$('.filter-chip',filterList).forEach(button => {
      const active=button.dataset.category===activeCategory;
      button.classList.toggle('is-active',active); button.setAttribute('aria-pressed',String(active));
    });
    $('#gallery-count').textContent=`${visible} ${visible===1?'poster':'posters'} · portrait 4:5`;
    $('#empty-state').hidden=visible>0;
    templateGrid.hidden=visible===0;
  }

  function renderTemplateFields() {
    const template=getTemplate();
    const holder=$('#template-fields'); holder.replaceChildren();
    const order=Array.isArray(template.fieldOrder) ? template.fieldOrder.filter(key=>!['shop','brandLine'].includes(key)) : ['eyebrow','headline','body','primary','secondary','cta'].filter(key=>template.labels?.[key]);
    order.forEach((key,index) => {
      const wrapper=document.createElement('div'); wrapper.className='dynamic-field';
      const label=document.createElement('label'); label.className='field-label'; label.htmlFor=`poster-field-${key}`; label.textContent=template.labels[key];
      let input;
      const value=getFieldValue(template.id,key);
      if (key==='body' || key==='headline' || (template.variant==='mane-edit' && value.length>48)) { input=document.createElement('textarea'); input.rows=key==='body'?3:value.length>82?3:2; }
      else { input=document.createElement('input'); input.type='text'; }
      input.id=`poster-field-${key}`; input.className='text-input'; input.maxLength=FIELD_LIMITS[key] || 240; input.dataset.templateField=key;
      input.value=value;
      label.appendChild(input);
      wrapper.appendChild(label);
      holder.appendChild(wrapper);
    });
    $('#studio-title').textContent=template.title;
    $('#studio-category').textContent=`POSTER ${String(template.index).padStart(2,'0')} · ${template.category.toUpperCase()}`;
    $('#stepper-count').textContent=`${String(template.index).padStart(2,'0')} / ${String(TEMPLATES.length).padStart(2,'0')}`;
    $('#breadcrumb').textContent=template.title;
  }

  function setLogoSwatch(swatch,brand) {
    if (!swatch) return;
    const fallback=(brand.shop?.trim().charAt(0)||'K').toLocaleUpperCase();
    let initial=$('.logo-swatch-initial',swatch);
    if (!initial) {
      const legacyText=[...swatch.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
      initial=document.createElement('span'); initial.className='logo-swatch-initial'; initial.textContent=legacyText||fallback;
      swatch.prepend(initial);
      [...swatch.childNodes].forEach(node=>{if(node!==initial&&node.nodeType===Node.TEXT_NODE)node.remove();});
    }
    initial.textContent=fallback;
    let image=$('img',swatch);
    if (brand.logo) {
      if (!image) { image=document.createElement('img'); image.alt='Current salon logo'; swatch.appendChild(image); }
      if (image.src!==brand.logo) image.src=brand.logo;
      image.style.objectFit=brand.logoFit||'contain';
      image.style.borderRadius='inherit';
      initial.hidden=true;
    } else {
      image?.remove();
      initial.hidden=false;
    }
    const radius={circle:'50%',rounded:'22%',square:'3px',none:'0'}[brand.logoShape]||'50%';
    swatch.style.borderRadius=radius;
    const isPreview=swatch.id==='guideline-preview-logo';
    swatch.style.backgroundColor=!brand.logo&&isPreview?'#fefaeb':brand.logoTransparent?'transparent':cleanHex(brand.logoBackground,'#fefaeb');
    swatch.style.color=isPreview?'#613321':'#68452e';
    swatch.classList.toggle('has-image',Boolean(brand.logo));
  }

  function updateBrandPanel() {
    const brand=getPosterBrand(currentTemplateId);
    const shop=$('#brand-name-input'),footer=$('#brand-footer-input'),line=$('#brand-line-input');
    if (shop && document.activeElement!==shop) shop.value=brand.shop;
    if (footer && document.activeElement!==footer) footer.value=brand.footer;
    if (line && document.activeElement!==line) line.value=brand.brandLine;
    setLogoSwatch($('#logo-swatch'),{...brand,...getPosterLogoStyle(currentTemplateId)});
    $('#logo-state').textContent=brand.logo?'Logo on this poster':'No logo on this poster';
    $('#logo-trigger').textContent=brand.logo?'Replace':'Add logo';
    $('#remove-logo').hidden=!brand.logo;
    const useButton=$('#use-guidelines-on-poster');
    if (useButton) useButton.textContent='Apply identity to this poster';
  }

  function updateGuidelinesPanel() {
    const brand=state.guidelines;
    for (const [id,key] of [['guideline-shop-input','shop'],['guideline-footer-input','footer'],['guideline-line-input','brandLine']]) {
      const input=$(`#${id}`); if (input && document.activeElement!==input) input.value=brand[key];
    }
    const fit=$('#guideline-logo-fit'),shape=$('#guideline-logo-shape');
    if (fit) fit.value=brand.logoFit;
    if (shape) shape.value=brand.logoShape;
    if (fit) syncFieldPicker(fit);
    if (shape) syncFieldPicker(shape);
    setLogoSwatch($('#guideline-logo-swatch'),brand);
    $('#guideline-logo-state').textContent=brand.logo?'Logo saved in guidelines':'No logo in guidelines';
    $('#guideline-logo-trigger').textContent=brand.logo?'Replace':'Add logo';
    $('#guideline-remove-logo').hidden=!brand.logo;
    const preview=$('#guideline-preview-logo');
    setLogoSwatch(preview,brand);
    $('#guideline-preview-shop').textContent=brand.shop||'Your salon name';
    $('#guideline-preview-signature').textContent=brand.brandLine||'Salon tagline';
    $('#guideline-preview-line').textContent=brand.footer||'Brand signature';
    updateGuidelineThemePreview();
  }

  function matchingThemePosterCount() {
    const keys=['shop','footer','brandLine','logo','logoFit','logoShape','logoTransparent'];
    return TEMPLATES.filter(template=>{
      const applied=getPosterBrand(template.id);
      return keys.every(key=>(applied[key]??null)===(state.guidelines[key]??null));
    }).length;
  }

  function updateGuidelineThemePreview() {
    const previewTemplate=TEMPLATES.find(template=>template.id==='hair-called')||TEMPLATES[0];
    const surface=cleanHex(previewTemplate.surfaceColor,DEFAULT_THEME_SURFACE);
    const ink=DEFAULT_BRAND_COLOR,accent=DEFAULT_ACCENT_COLOR;
    const preview=$('.guidelines-preview-card');
    if (preview) {
      preview.style.setProperty('--guideline-brand-surface','#613321');
      preview.style.setProperty('--guideline-brand-ink','#f7f0e2');
      preview.style.setProperty('--guideline-accent',accent);
    }
    const miniPoster=$('#guideline-poster-mini');
    if (miniPoster) {
      miniPoster.style.setProperty('--guideline-poster-paper',surface);
      miniPoster.style.setProperty('--guideline-poster-ink',ink);
      miniPoster.style.setProperty('--guideline-poster-accent',accent);
    }
    const miniArt=$('#guideline-poster-artwork');
    if (miniArt) miniArt.style.removeProperty('filter');
    const miniShop=$('#guideline-poster-shop');
    if (miniShop) miniShop.textContent=state.guidelines.shop||'YOUR SALON';
    const matchingPosters=matchingThemePosterCount();
    const status=$('#guideline-preview-status');
    if (status) status.textContent=matchingPosters===TEMPLATES.length?'APPLIED TO ALL 12':matchingPosters?`APPLIED TO ${matchingPosters} / 12`:'PROFILE ONLY';
  }

  function updateHeroBrandCard() {
    const card=$('.hero-note');
    if (!card) return;
    for (const key of ['--hero-brand-surface','--hero-brand-ink','--hero-brand-border']) card.style.removeProperty(key);
    const message=$('#hero-note-message'),matching=matchingThemePosterCount();
    if (!matching) {
      if (message) message.textContent='Set your salon name and tagline, then apply them to one poster or the full collection.';
      return;
    }
    if (message) message.textContent=matching===TEMPLATES.length?'Your salon identity is applied to all 12 designs. Browse the collection below.':`Your salon identity is applied to ${matching} of 12 designs.`;
  }

  function updateBindings(key,sourceNode=null,onlyTemplate=null) {
    const posters=onlyTemplate?$$(`.poster[data-template-id="${onlyTemplate}"]`):$$('.poster[data-template-id]');
    for (const poster of posters) {
      const id=poster.dataset.templateId;
      const nodes=key?poster.querySelectorAll(`[data-field="${key}"]`):poster.querySelectorAll('[data-field]');
      nodes.forEach(node=>{
        if (node===sourceNode || (node===document.activeElement && node.isContentEditable)) return;
        setPosterFieldText(node,getFieldValue(id,node.dataset.field));
      });
    }
  }

  function setField(field,value,id=currentTemplateId,sourceNode=null) {
    const limit=FIELD_LIMITS[field]||240;
    const text=safeText(String(value??''),limit);
    if (SHARED_KEYS.has(field)) {
      ensureTemplateState(id);
      state.posterBrandOverrides[id][field]=text;
    } else { ensureTemplateState(id); state.fields[id][field]=text; }
    updateBindings(SHARED_KEYS.has(field)?null:field,sourceNode,id);
    if (SHARED_KEYS.has(field) && id===currentTemplateId) updateBrandPanel();
    syncVisibleFieldInputs(field,id);
    if (id===currentTemplateId && selectedLayer?.node?.dataset.field===field) requestAnimationFrame(fitSelection);
    saveState();
  }

  function syncVisibleFieldInputs(field,id) {
    if (id!==currentTemplateId) return;
    if (SHARED_KEYS.has(field)) {
      const target=field==='shop'?$('#brand-name-input'):field==='brandLine'?$('#brand-line-input'):field==='footer'?$('#brand-footer-input'):null;
      if (target && document.activeElement!==target) target.value=getFieldValue(id,field);
      updateBrandPanel();
    } else {
      const target=$(`[data-template-field="${field}"]`);
      if (target && document.activeElement!==target) target.value=state.fields[id][field]??'';
    }
  }

  function syncHeader(view) {
    const isStudio=view==='studio';
    const isGuidelines=view==='guidelines';
    galleryScreen.hidden=isStudio||isGuidelines;
    studioScreen.hidden=!isStudio;
    brandScreen.hidden=!isGuidelines;
    $('#header-back').hidden=!isStudio;
    $('#header-export').hidden=!isStudio;
    $('#header-context').hidden=false;
    $('#open-brand-guidelines').hidden=view!=='gallery';
    $('#breadcrumb').textContent=isStudio?getTemplate().title:isGuidelines?'Brand Guidelines':'Your poster library';
    if (!isStudio) { selectedLayer=null; manualZoom=null; }
    if (view==='gallery') renderGalleryFromState();
  }

  function recordAppRoute(view,templateId=null) {
    try {
      const current=history.state;
      const next={maneEditPosterStudio:true,view,...(templateId?{templateId}:{})};
      if (current?.maneEditPosterStudio===true&&current.view===view) history.replaceState(next,'',location.href);
      else history.pushState(next,'',location.href);
    } catch (_) {}
  }

  function returnToGallery() {
    const current=history.state;
    if (current?.maneEditPosterStudio===true&&current.view!=='gallery') { history.back(); return; }
    showGallery();
  }

  function setupAppHistory() {
    try {
      history.replaceState({maneEditPosterStudio:true,view:'gallery',root:true},'',location.href);
      history.pushState({maneEditPosterStudio:true,view:'gallery',guard:true},'',location.href);
    } catch (_) {}
    window.addEventListener('popstate',event=>{
      const route=event.state;
      if (route?.maneEditPosterStudio===true&&route.view==='studio'&&route.templateId) { openStudio(route.templateId,{fromHistory:true}); return; }
      if (route?.maneEditPosterStudio===true&&route.view==='guidelines') { openBrandGuidelines({fromHistory:true}); return; }
      showGallery();
      if (!route?.maneEditPosterStudio||route.root) {
        try { history.pushState({maneEditPosterStudio:true,view:'gallery',guard:true},'',location.href); } catch (_) {}
      }
    });
  }

  function renderGalleryFromState() {
    if (!galleryBuilt) { buildGallery(); updateBrandPanel(); return; }
    for (const id of dirtyPosterIds) refreshGalleryCard(id);
    dirtyPosterIds.clear();
    updateBrandPanel(); filterGallery();
  }

  function syncStudioToggle() {
    const button=$('#toggle-sidebar'), mobile=matchMedia('(max-width:760px)').matches;
    if (mobile) {
      sidebarCollapsed=false;
      studioLayout.classList.remove('is-sidebar-collapsed');
      button.setAttribute('aria-controls','stage-panel');
      button.setAttribute('aria-expanded',String(!previewCollapsed));
      $('#toggle-sidebar-label').textContent=previewCollapsed?'Show preview':'Hide preview';
    } else {
      previewCollapsed=false;
      studioLayout.classList.remove('is-preview-collapsed');
      button.setAttribute('aria-controls','editor-sidebar');
      button.setAttribute('aria-expanded',String(!sidebarCollapsed));
      $('#toggle-sidebar-label').textContent=sidebarCollapsed?'Show controls':'Hide controls';
    }
  }

  function openStudio(id,{fromHistory=false}={}) {
    flushSaveState(); window.scrollTo(0,0);
    if (!TEMPLATES.some(item=>item.id===id)) id=TEMPLATES[0].id;
    if (!fromHistory) recordAppRoute('studio',id);
    currentTemplateId=id; selectedLayer=null; manualZoom=null; sidebarCollapsed=false; previewCollapsed=false;
    studioLayout.classList.remove('is-sidebar-collapsed','is-preview-collapsed');
    syncStudioToggle();
    syncHeader('studio'); renderTemplateFields(); updateBrandPanel(); mountCurrentPoster();
    openPanel('content'); $('#content-panel').scrollTop=0; $('#layers-panel').scrollTop=0;
    requestAnimationFrame(syncCanvasScale);
  }

  function openBrandGuidelines({fromHistory=false}={}) {
    flushSaveState(); window.scrollTo(0,0);
    if (!fromHistory) recordAppRoute('guidelines');
    syncHeader('guidelines');
    updateGuidelinesPanel();
  }

  function showGallery() {
    flushSaveState(); window.scrollTo(0,0);
    if (currentPoster) currentPoster.querySelectorAll('[contenteditable="true"]').forEach(el=>el.blur());
    selectedLayer=null; syncHeader('gallery'); filterGallery(); requestAnimationFrame(fitThumbnails);
  }

  function mountCurrentPoster() {
    const template=getTemplate();
    ensureTemplateState(template.id);
    canvasWrap.replaceChildren();
    currentPoster=createPosterNode(template,false);
    canvasWrap.appendChild(currentPoster);
    selectedLayer=null;
    renderTemplateFields();
    updateBrandPanel();
    renderLayerList();
    showNoSelection();
    requestAnimationFrame(() => { syncCanvasScale(); fitSelection(); });
  }

  function wirePosterEvents(poster,template) {
    poster.addEventListener('click',event => {
      if (event.target.closest('.selection-outline')) return;
      const logoButton=event.target.closest('.logo');
      if (logoButton) { selectLayer('logo',logoButton); return; }
      const node=event.target.closest('[data-layer-key]');
      if (node && node.dataset.layerKey!=='background') selectLayer(node.dataset.layerKey,node);
    });
    poster.addEventListener('input',event => {
      const node=event.target.closest('[data-layer-key]');
      if (!node || !node.isContentEditable) return;
      const value=plainTextFromEditable(node);
      if (node.dataset.field) { setField(node.dataset.field,value,template.id,node); fitManeFieldText(node); }
      else saveEditableLayerText(node,value,template.id);
      if (selectedLayer?.node===node) { syncLayerTextControl(node); requestAnimationFrame(fitSelection); }
    });
    poster.addEventListener('paste',event => {
      const node=event.target.closest('[contenteditable="true"]');
      if (!node) return;
      event.preventDefault();
      const text=(event.clipboardData || window.clipboardData)?.getData('text/plain') || '';
      document.execCommand('insertText',false,text.replace(/\r\n?/g,'\n'));
    });
    poster.addEventListener('keydown',event => {
      const node=event.target.closest('[contenteditable="true"]');
      if (!node || event.key!=='Enter') return;
      if (event.shiftKey) {
        event.preventDefault();
        document.execCommand('insertLineBreak',false,null);
      } else {
        event.preventDefault();
        document.execCommand('insertText',false,' ');
      }
    });
  }

  function plainTextFromEditable(node) {
    return (node.innerText || node.textContent || '')
      .replace(/\u00a0/g,' ')
      .replace(/\r\n?/g,'\n')
      .split('\n').map(line=>line.replace(/[\t ]{2,}/g,' ').trim())
      .join('\n').slice(0,FIELD_LIMITS[node.dataset.field] || 400);
  }

  function saveEditableLayerText(node,value,id) {
    const key=node.dataset.layerKey;
    if (key.startsWith('custom:')) {
      const customId=key.slice(7); const layer=(state.customLayers[id]||[]).find(item=>item.id===customId);
      if (layer) layer.text=value;
    } else {
      ensureTemplateState(id); state.freeText[id][key]=safeText(value,120);
    }
    saveState();
  }

  function currentPosterLayer(key) {
    if (!currentPoster) return null;
    if (key==='background') return $('.poster-surface-layer',currentPoster) || currentPoster;
    return $$('[data-layer-key]',currentPoster).find(node=>node.dataset.layerKey===key) || null;
  }

  function getLayerType(node,key) {
    if (key==='background') return 'background';
    return node?.dataset.layerType || 'text';
  }
  function getLayerLabel(node,key) {
    if (key==='background') return 'Poster background';
    return node?.dataset.layerLabel || 'Poster object';
  }
  function getLayerProps(key,id=currentTemplateId) {
    ensureTemplateState(id);
    return state.layouts[id][key] || (state.layouts[id][key]={});
  }
  function getStackOwner(node) { return node?.closest('.brand,.bottom,.foot') || node; }

  function renderLayerList() {
    if (!currentPoster) return;
    layerList.replaceChildren();
    const records=[];
    const nodes=$$('[data-layer-key]',currentPoster).filter(node=>node.dataset.layerKey!=='background'&&!node.classList.contains('selection-outline'));
    for (const node of nodes.reverse()) records.push({key:node.dataset.layerKey,node,label:getLayerLabel(node,node.dataset.layerKey),type:getLayerType(node,node.dataset.layerKey)});
    records.forEach(record => {
      const row=document.createElement('button'); row.type='button'; row.className='layer-row'; row.dataset.key=record.key; row.setAttribute('role','option');
      const props=record.key==='background'?{}:getLayerProps(record.key);
      const visible=props.visible!==false && record.node.style.visibility!=='hidden';
      if (!visible) row.classList.add('is-hidden');
      if (selectedLayer?.key===record.key) { row.classList.add('is-selected'); row.setAttribute('aria-selected','true'); }
      const glyph=document.createElement('span'); glyph.className='layer-glyph'; glyph.textContent=record.type==='image'||record.type==='logo'?'▧':record.type==='shape'?'◇':record.type==='background'?'◼':'T';
      const label=document.createElement('span'); label.className='layer-label'; label.textContent=record.label;
      const kind=document.createElement('span'); kind.className='layer-kind'; kind.textContent=visible?record.type:'hidden';
      row.append(glyph,label,kind);
      row.addEventListener('click',()=>selectLayer(record.key,record.node));
      layerList.appendChild(row);
    });
  }

  function openPanel(name) {
    const isLayers=name==='layers';
    $('#content-panel').hidden=isLayers;
    $('#layers-panel').hidden=!isLayers;
    $$('[data-panel-tab]').forEach(button=>{
      const active=button.dataset.panelTab===name;
      button.classList.toggle('is-active',active); button.setAttribute('aria-selected',String(active));
    });
    if (isLayers) { renderLayerList(); fitSelection(); }
  }

  function revealLayerProperties() {
    const panel=$('#layers-panel'), target=$('#properties-section');
    if (!panel || panel.hidden || !target) return;
    const panelRect=panel.getBoundingClientRect(), targetRect=target.getBoundingClientRect();
    const relativeTop=targetRect.top-panelRect.top;
    if (relativeTop < 4 || relativeTop > Math.min(120,panel.clientHeight*.35)) {
      const nextTop=Math.max(0,panel.scrollTop+relativeTop-8);
      panel.scrollTo({top:nextTop,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
  }

  function selectLayer(key,node=currentPosterLayer(key)) {
    if (!node || key==='background') return;
    selectedLayer={key,node};
    openPanel('layers');
    showLayerProperties(node,key);
    fitSelection();
    requestAnimationFrame(revealLayerProperties);
  }

  function showNoSelection() {
    layerProperties.hidden=true; noSelection.hidden=false;
    if (currentPoster) {
      const outline=$('.selection-outline',currentPoster);
      if (outline) outline.hidden=true;
    }
  }

  function rgbToHex(color) {
    if (!color) return '#613321';
    if (color.startsWith('#')) return color.length===4 ? '#'+[...color.slice(1)].map(c=>c+c).join('') : color.slice(0,7);
    const m=color.match(/rgba?\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/i);
    return m ? '#'+[m[1],m[2],m[3]].map(v=>Number(v).toString(16).padStart(2,'0')).join('') : '#613321';
  }

  function showLayerProperties(node,key) {
    layerProperties.hidden=false; noSelection.hidden=true;
    const type=getLayerType(node,key);
    const isText=type==='text' || node.isContentEditable;
    $('#selected-layer-name').textContent=getLayerLabel(node,key);
    $('#layer-type-icon').textContent=type==='image'||type==='logo'?'▧':type==='shape'?'◇':type==='background'?'◼':'T';
    textProperties.hidden=!isText; styleToggles.hidden=!isText;
    layerTextLabel.hidden=!isText; layerTextValue.hidden=!isText;
    imageButtons.hidden=!(type==='image'||type==='logo');
    const isBackground=key==='background';
    $('#background-layer-help').hidden=!isBackground;
    $('#box-size-controls').hidden=isBackground;
    $('#transform-grid').hidden=isBackground;
    $('#rotation-actions').hidden=isBackground;
    $('.layer-buttons').hidden=isBackground;
    $('#layer-help').hidden=isBackground;
    $('#layer-help').textContent=isText
      ? 'Text wraps inside this box. Drag the lower-right handle to resize; use the top-left handle to move.'
      : key==='art'?'This poster’s transparent artwork is its own layer. Move, scale, rotate, hide or replace it without changing the paper or any other poster.'
      : key==='decoration'?'This extra illustration is a separate layer from the main artwork and poster paper.'
      : key==='qr'?'This QR code is a separate image layer. Replace it without changing the card artwork or poster paper.'
      : 'Drag the lower-right handle to resize. Set exact box width and height below.';
    $('#logo-style-controls').hidden=type!=='logo';
    $('#remove-selected-logo').hidden=type!=='logo'||!getPosterBrand(currentTemplateId).logo;
    $('#replace-image-trigger').textContent=type==='logo'?'Replace this poster’s logo…':'Replace image…';
    if (type==='logo') {
      const style=getPosterLogoStyle(currentTemplateId);
      $('#layer-logo-fit').value=style.logoFit;
      $('#layer-logo-shape').value=style.logoShape;
    }
    if (isText) {
      const value=node.dataset.field ? getFieldValue(currentTemplateId,node.dataset.field) : node.dataset.layerKey?.startsWith('custom:') ? (state.customLayers[currentTemplateId]||[]).find(x=>`custom:${x.id}`===node.dataset.layerKey)?.text || '' : state.freeText[currentTemplateId]?.[key] ?? (node.innerText||node.textContent||'');
      layerTextValue.value=value;
      const computed=getComputedStyle(node);
      const family=FONT_WHITELIST.has(computed.fontFamily.replace(/["']/g,'').split(',')[0].trim()) ? computed.fontFamily.replace(/["']/g,'').split(',')[0].trim() : 'Fraunces';
      $('#layer-font').value=family;
      const props=key==='background'?{}:getLayerProps(key);
      const size=props.fontSize ?? Math.round(parseFloat(computed.fontSize)||42);
      $('#layer-size').value=String(Math.min(560,Math.max(8,size))); $('#layer-size-value').textContent=`${size}px`;
      $('#layer-align').value=props.textAlign || (['left','center','right'].includes(computed.textAlign)?computed.textAlign:'left');
      $('#toggle-bold').setAttribute('aria-pressed',String((props.fontWeight || computed.fontWeight)==='bold' || Number(props.fontWeight || computed.fontWeight)>=700));
      $('#toggle-italic').setAttribute('aria-pressed',String((props.fontStyle || computed.fontStyle)==='italic'));
    }
    const props=key==='background'?{}:getLayerProps(key);
    const boxWidth=props.width ?? (parseFloat(node.style.width)||node.offsetWidth||120);
    const boxHeight=props.height ?? (parseFloat(node.style.minHeight)||parseFloat(node.style.height)||node.offsetHeight||40);
    $('#layer-width').value=String(Math.round(boxWidth));
    $('#layer-height').value=String(Math.round(boxHeight));
    const scale=props.scale ?? 1, rotate=props.rotate ?? 0, opacity=props.opacity ?? Number(getComputedStyle(node).opacity||1);
    $('#layer-scale').value=String(scale); $('#layer-scale-value').textContent=`${Math.round(scale*100)}%`;
    $('#layer-rotate').value=String(rotate); $('#layer-rotate-value').textContent=`${Math.round(rotate)}°`;
    $('#layer-opacity').value=String(Math.max(.1,opacity)); $('#layer-opacity-value').textContent=`${Math.round(opacity*100)}%`;
    $('#toggle-layer-visibility').textContent=props.visible===false || node.style.visibility==='hidden'?'Show layer':'Hide layer';
    syncAppFieldPickers();
  }

  function fitSelection() {
    if (!currentPoster || !selectedLayer) return;
    const overlay=$('.selection-outline',currentPoster);
    if (!overlay) return;
    const node=selectedLayer.node;
    const props=selectedLayer.key==='background'?{}:getLayerProps(selectedLayer.key);
    if (props.visible===false || node.style.visibility==='hidden') { overlay.hidden=true; return; }
    const posterRect=currentPoster.getBoundingClientRect();
    const rect=selectedLayer.key==='background'?posterRect:node.getBoundingClientRect();
    if (!canvasScale || rect.width===0 || rect.height===0) { overlay.hidden=true; return; }
    overlay.classList.toggle('background-selection',selectedLayer.key==='background');
    const fullCanvas=rect.width/canvasScale>=POSTER_W*.8&&rect.height/canvasScale>=POSTER_H*.8;
    overlay.classList.toggle('full-canvas-selection',fullCanvas);
    overlay.style.left=`${(rect.left-posterRect.left)/canvasScale}px`;
    overlay.style.top=`${(rect.top-posterRect.top)/canvasScale}px`;
    overlay.style.width=`${rect.width/canvasScale}px`;
    overlay.style.height=`${rect.height/canvasScale}px`;
    overlay.hidden=false;
  }

  function applyLayerPropsToNode(node,key) {
    if (!node || key==='background') return;
    const props=getLayerProps(key);
    applyLayerBoxSize(node,props);
    if (props.x!==undefined || props.y!==undefined) node.style.translate=`${props.x||0}px ${props.y||0}px`;
    if (props.scale!==undefined) node.style.scale=String(props.scale);
    if (props.rotate!==undefined) node.style.rotate=`${props.rotate}deg`;
    if (props.opacity!==undefined) node.style.opacity=String(props.opacity);
    if (props.visible!==undefined) node.style.visibility=props.visible?'visible':'hidden';
    if (props.zIndex!==undefined) getStackOwner(node).style.zIndex=String(props.zIndex);
    if (props.fontSize!==undefined) node.style.fontSize=`${props.fontSize}px`;
    if (props.fontFamily) node.style.fontFamily=props.fontFamily;
    if (props.textAlign) node.style.textAlign=props.textAlign;
    if (props.fontWeight) node.style.fontWeight=props.fontWeight;
    if (props.fontStyle) node.style.fontStyle=props.fontStyle;
    if (key==='logo') applyLogoAppearance(node,currentTemplateId);
    if (node.classList.contains('mane-field')) fitManeFieldText(node);
  }

  function changeLayerProperty(property,value) {
    if (!selectedLayer) return;
    const {key,node}=selectedLayer;
    if (key==='background') return;
    const props=getLayerProps(key);
    if (property==='fontFamily') props.fontFamily=FONT_WHITELIST.has(value)?value:'Fraunces';
    else if (property==='textAlign') props.textAlign=['left','center','right'].includes(value)?value:'left';
    else if (property==='fontSize') props.fontSize=finiteNumber(value,42,8,560);
    else if (property==='width') props.width=finiteNumber(value,parseFloat(node.style.width)||120,24,1080);
    else if (property==='height') props.height=finiteNumber(value,parseFloat(node.style.minHeight)||parseFloat(node.style.height)||40,24,1350);
    else if (property==='scale') props.scale=finiteNumber(value,1,.15,4);
    else if (property==='rotate') {
      props.rotate=finiteNumber(value,0,-180,180);
      const input=$('#layer-rotate');
      if (input) { input.value=String(props.rotate); $('#layer-rotate-value').textContent=`${Math.round(props.rotate)}°`; }
    }
    else if (property==='opacity') props.opacity=finiteNumber(value,1,.1,1);
    else if (property==='fontWeight') props.fontWeight=['normal','bold','600','700','800','900'].includes(String(value))?String(value):'600';
    else if (property==='fontStyle') props.fontStyle=value==='italic'?'italic':'normal';
    else if (property==='logoFit') props.logoFit=LOGO_FITS.has(value)?value:'contain';
    else if (property==='logoShape') props.logoShape=LOGO_SHAPES.has(value)?value:'circle';
    applyLayerPropsToNode(node,key); fitSelection(); saveState();
  }

  function rotateSelectedBy(degrees) {
    if (!selectedLayer || selectedLayer.key==='background') return;
    const current=getLayerProps(selectedLayer.key).rotate||0;
    changeLayerProperty('rotate',current+degrees);
  }

  function syncLayerTextControl(node) {
    if (selectedLayer?.node===node && document.activeElement!==layerTextValue) layerTextValue.value=plainTextFromEditable(node);
  }

  function selectedText(value) {
    if (!selectedLayer) return;
    const {node,key}=selectedLayer;
    if (getLayerType(node,key)!=='text' && !node.isContentEditable) return;
    const text=safeText(String(value),FIELD_LIMITS[node.dataset.field]||400);
    if (node.dataset.field) setField(node.dataset.field,text,currentTemplateId,null);
    else { node.textContent=text; saveEditableLayerText(node,text,currentTemplateId); }
    if (document.activeElement!==layerTextValue) layerTextValue.value=text;
    requestAnimationFrame(fitSelection);
  }

  function wireSelectionHandles(overlay) {
    overlay.querySelectorAll('[data-handle]').forEach(handle => handle.addEventListener('pointerdown',beginHandleInteraction));
  }

  function beginHandleInteraction(event) {
    if (!selectedLayer || selectedLayer.key==='background') return;
    event.preventDefault(); event.stopPropagation();
    const mode=event.currentTarget.dataset.handle;
    const node=selectedLayer.node;
    const rect=node.getBoundingClientRect();
    const props=getLayerProps(selectedLayer.key);
    const centerX=rect.left+rect.width/2, centerY=rect.top+rect.height/2;
    const isTextBox=Boolean(node.isContentEditable || getLayerType(node,selectedLayer.key)==='text');
    const initialWidth=props.width ?? (parseFloat(node.style.width)||rect.width/Math.max(.05,canvasScale));
    const initialHeight=props.height ?? (parseFloat(node.style.minHeight)||parseFloat(node.style.height)||rect.height/Math.max(.05,canvasScale));
    interaction={mode,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,initialX:props.x||0,initialY:props.y||0,initialScale:props.scale??1,initialWidth,initialHeight,isTextBox,initialRotate:props.rotate||0,rect,centerX,centerY,startAngle:Math.atan2(event.clientY-centerY,event.clientX-centerX)*180/Math.PI};
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch (_) {}
    window.addEventListener('pointermove',moveSelectedLayer);
    window.addEventListener('pointerup',endHandleInteraction,{once:true});
    window.addEventListener('pointercancel',endHandleInteraction,{once:true});
  }

  function moveSelectedLayer(event) {
    if (!interaction || !selectedLayer) return;
    const props=getLayerProps(selectedLayer.key);
    const dx=(event.clientX-interaction.startX)/Math.max(.05,canvasScale);
    const dy=(event.clientY-interaction.startY)/Math.max(.05,canvasScale);
    if (interaction.mode==='move') { props.x=finiteNumber(interaction.initialX+dx,0,-2000,2000); props.y=finiteNumber(interaction.initialY+dy,0,-2000,2000); }
    else if (interaction.mode==='resize') {
      if (interaction.isTextBox) {
        props.width=finiteNumber(interaction.initialWidth+dx,interaction.initialWidth,24,1080);
        props.height=finiteNumber(interaction.initialHeight+dy,interaction.initialHeight,24,1350);
        $('#layer-width').value=String(Math.round(props.width));
        $('#layer-height').value=String(Math.round(props.height));
      } else {
        const basis=Math.max(30,Math.max(interaction.rect.width,interaction.rect.height)/Math.max(.05,canvasScale));
        props.scale=finiteNumber(interaction.initialScale*(1+(dx+dy)/(2*basis)),1,.15,4);
        $('#layer-scale').value=String(props.scale); $('#layer-scale-value').textContent=`${Math.round(props.scale*100)}%`;
      }
    } else if (interaction.mode==='rotate') {
      const angle=Math.atan2(event.clientY-interaction.centerY,event.clientX-interaction.centerX)*180/Math.PI;
      let next=interaction.initialRotate+angle-interaction.startAngle;
      while(next>180) next-=360; while(next<-180) next+=360;
      props.rotate=finiteNumber(next,0,-180,180);
      $('#layer-rotate').value=String(props.rotate); $('#layer-rotate-value').textContent=`${Math.round(props.rotate)}°`;
    }
    applyLayerPropsToNode(selectedLayer.node,selectedLayer.key); fitSelection();
  }

  function endHandleInteraction() {
    if (!interaction) return;
    interaction=null;
    window.removeEventListener('pointermove',moveSelectedLayer);
    saveState();
  }

  function getCanvasBounds(node) {
    const posterRect=currentPoster.getBoundingClientRect(); const rect=node.getBoundingClientRect();
    return {x:(rect.left-posterRect.left)/canvasScale,y:(rect.top-posterRect.top)/canvasScale,width:rect.width/canvasScale,height:rect.height/canvasScale};
  }

  function makeId() { return `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`; }
  function addTextLayer() {
    const layer={id:makeId(),name:'New text',type:'text',text:'Your new text',x:130,y:260,width:580,height:130,scale:1,rotate:0,opacity:1,visible:true,fontFamily:'Fraunces',fontSize:64,color:DEFAULT_BRAND_COLOR,textAlign:'left',fontWeight:'700',fontStyle:'normal'};
    state.customLayers[currentTemplateId].push(layer);
    const node=renderOneCustomLayer(currentPoster,layer,false);
    selectLayer(`custom:${layer.id}`,node); saveState(); layerTextValue.focus(); layerTextValue.select();
  }

  function renderOneCustomLayer(poster,layer,thumbnail=false) {
    let node;
    if (layer.type==='image') { node=document.createElement('img'); node.src=layer.src; node.alt=layer.name || 'Added image'; node.draggable=false; }
    else { node=document.createElement('div'); node.textContent=layer.text||'New text'; node.contentEditable=thumbnail?'false':'true'; node.spellcheck=false; }
    node.className=`custom-poster-layer ${layer.type==='image'?'custom-image-layer':'custom-text-layer'}`;
    node.dataset.layerKey=`custom:${layer.id}`; node.dataset.layerType=layer.type; node.dataset.layerLabel=layer.name|| (layer.type==='image'?'Added image':'Text box');
    if (layer.type==='image') node.dataset.artworkId=`${poster.dataset.templateId}:${layer.id}`;
    node.tabIndex=thumbnail?-1:0;
    node.style.position='absolute'; node.style.left=`${layer.x}px`; node.style.top=`${layer.y}px`; node.style.width=`${layer.width}px`; node.style.height=`${layer.height}px`; node.style.opacity=String(layer.opacity??1); node.style.visibility=layer.visible===false?'hidden':'visible'; node.style.translate=`${layer.offsetX||0}px ${layer.offsetY||0}px`; node.style.scale=String(layer.scale||1); node.style.rotate=`${layer.rotate||0}deg`; node.style.zIndex=String(layer.zIndex??15);
    if (layer.type==='image') node.style.objectFit='contain';
    else { node.style.fontFamily=layer.fontFamily||'Fraunces'; node.style.fontSize=`${layer.fontSize||54}px`; node.style.fontWeight=layer.fontWeight||'600'; node.style.fontStyle=layer.fontStyle||'normal'; node.style.color=DEFAULT_BRAND_COLOR; node.style.textAlign=layer.textAlign||'left'; node.style.whiteSpace='pre-wrap'; node.style.lineHeight='1.15'; node.style.outline='none'; }
    poster.appendChild(node); return node;
  }

  function duplicateSelectedLayer() {
    if (!selectedLayer || selectedLayer.key==='background') return;
    const {node,key}=selectedLayer;
    let layer;
    if (key.startsWith('custom:')) {
      const old=(state.customLayers[currentTemplateId]||[]).find(item=>`custom:${item.id}`===key);
      if (!old) return;
      layer={...old,id:makeId(),name:`${old.name} copy`,x:old.x+28,y:old.y+28};
    } else {
      const type=getLayerType(node,key), bounds=getCanvasBounds(node), props=getLayerProps(key);
      if (type==='image'||type==='logo') {
        let src=type==='logo'?getPosterBrand(currentTemplateId).logo:node.querySelector('img')?.src;
        if (!src && key==='art') src=$('.art img',currentPoster)?.src;
        if (!src || !src.startsWith('data:image/')) { showToast('Upload a logo or image before duplicating this layer.'); return; }
        layer={id:makeId(),name:`${getLayerLabel(node,key)} copy`,type:'image',src,x:bounds.x+24,y:bounds.y+24,width:Math.max(50,bounds.width),height:Math.max(50,bounds.height),scale:props.scale||1,rotate:props.rotate||0,opacity:props.opacity??1,visible:true,fontFamily:'Fraunces',fontSize:52,color:'#613321',textAlign:'left',fontWeight:'600',fontStyle:'normal'};
      } else if (type==='text') {
        const cs=getComputedStyle(node);
        layer={id:makeId(),name:`${getLayerLabel(node,key)} copy`,type:'text',text:node.dataset.field?getFieldValue(currentTemplateId,node.dataset.field):node.innerText||node.textContent||'New text',x:bounds.x+22,y:bounds.y+22,width:Math.max(100,bounds.width),height:Math.max(40,bounds.height),scale:props.scale||1,rotate:props.rotate||0,opacity:props.opacity??1,visible:true,fontFamily:props.fontFamily||cs.fontFamily.replace(/["']/g,'').split(',')[0],fontSize:props.fontSize||parseFloat(cs.fontSize)||48,color:DEFAULT_BRAND_COLOR,textAlign:props.textAlign||cs.textAlign,fontWeight:props.fontWeight||cs.fontWeight,fontStyle:props.fontStyle||cs.fontStyle};
      } else { showToast('This decorative shape can be moved and styled; duplicate it by adding a new text or image layer.'); return; }
    }
    state.customLayers[currentTemplateId].push(layer);
    const created=renderOneCustomLayer(currentPoster,layer,false);
    selectLayer(`custom:${layer.id}`,created); saveState();
  }

  function deleteSelectedLayer() {
    if (!selectedLayer || selectedLayer.key==='background') return;
    const {key,node}=selectedLayer;
    if (key.startsWith('custom:')) {
      const id=key.slice(7); state.customLayers[currentTemplateId]=state.customLayers[currentTemplateId].filter(layer=>layer.id!==id); node.remove();
    } else {
      const props=getLayerProps(key); props.visible=false; node.style.visibility='hidden';
    }
    selectedLayer=null; showNoSelection(); renderLayerList(); saveState();
  }

  function toggleSelectedVisibility() {
    if (!selectedLayer || selectedLayer.key==='background') return;
    const {key,node}=selectedLayer;
    const currently=key.startsWith('custom:') ? (state.customLayers[currentTemplateId].find(x=>`custom:${x.id}`===key)?.visible!==false) : getLayerProps(key).visible!==false;
    if (key.startsWith('custom:')) {
      const item=state.customLayers[currentTemplateId].find(x=>`custom:${x.id}`===key); if (item) item.visible=!currently;
    } else getLayerProps(key).visible=!currently;
    node.style.visibility=currently?'hidden':'visible';
    $('#toggle-layer-visibility').textContent=currently?'Show layer':'Hide layer';
    fitSelection(); renderLayerList(); saveState();
  }

  function reorderSelectedLayer(direction) {
    if (!selectedLayer || selectedLayer.key==='background') return;
    const {node,key}=selectedLayer;
    const owner=getStackOwner(node);
    const props=getLayerProps(key);
    const current=Number.isFinite(Number.parseInt(getComputedStyle(owner).zIndex,10)) ? Number.parseInt(getComputedStyle(owner).zIndex,10) : 0;
    props.zIndex=finiteNumber(current+direction*2,0,-10,1000);
    owner.style.zIndex=String(props.zIndex);
    renderLayerList(); saveState(); fitSelection();
  }

  function newBrandProfileId() { return `brand-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`; }
  function clearPosterLogoStyleOverrides(id) {
    const props=state.layouts[id]?.logo;
    if (!props) return;
    for (const key of ['logoFit','logoShape','logoBackground','logoTransparent']) delete props[key];
    if (!Object.keys(props).length) delete state.layouts[id].logo;
  }
  function pruneBrandProfiles() {
    const used=new Set(Object.values(state.posterProfileIds));
    used.add(DEFAULT_BRAND_PROFILE_ID);
    for (const id of Object.keys(state.brandProfiles)) if (!used.has(id)) delete state.brandProfiles[id];
  }
  function applyGuidelinesToPoster(id=currentTemplateId) {
    const profileId=newBrandProfileId();
    const profile=normalizeBrandProfile(state.guidelines);
    state.brandProfiles[profileId]={...profile};
    state.posterProfileIds[id]=profileId;
    delete state.backgrounds[id];
    delete state.posterBrandOverrides[id];
    clearPosterLogoStyleOverrides(id);
    pruneBrandProfiles();
    dirtyPosterIds.add(id);
    updateBindings(null,null,id);
    refreshPosterBrandColors(id);
    renderPosterLogos(id);
    if (id===currentTemplateId) updateBrandPanel();
    updateGuidelinesPanel(); updateHeroBrandCard();
    saveState(true);
    showToast(`Salon identity applied to ${getTemplate(id).title}; original colours are unchanged.`);
  }
  async function applyGuidelinesToAll() {
    const confirmed=await requestAppConfirmation('Apply salon identity to every poster?','This updates salon name, tagline, and logo across all 12 posters. Original artwork, poster colours, copy, and layer layouts stay in place.','Apply identity to all 12');
    if (!confirmed) return;
    const profileId=newBrandProfileId();
    const profile=normalizeBrandProfile(state.guidelines);
    state.brandProfiles[profileId]={...profile};
    state.appliedCollectionColor=null;
    for (const template of TEMPLATES) {
      state.posterProfileIds[template.id]=profileId;
      delete state.backgrounds[template.id];
      delete state.posterBrandOverrides[template.id];
      clearPosterLogoStyleOverrides(template.id);
      dirtyPosterIds.add(template.id);
    }
    pruneBrandProfiles();
    updateBindings(); refreshPosterBrandColors(); renderPosterLogos(); updateBrandPanel(); updateGuidelinesPanel(); updateHeroBrandCard();
    saveState(true);
    showToast('Salon identity applied across all 12 posters. Original colours are unchanged.');
  }
  async function resetCurrentPoster() {
    const confirmed=await requestAppConfirmation(`Reset “${getTemplate().title}”?`,'Only this poster will return to its original design. Your other posters and Brand Guidelines will stay unchanged.','Reset poster',true);
    if (!confirmed) return;
    const id=currentTemplateId,template=getTemplate(id);
    state.fields[id]={...template.defaults};
    dirtyPosterIds.add(id);
    delete state.backgrounds[id]; delete state.artOverrides[id]; delete state.decorationOverrides[id]; delete state.qrOverrides[id]; delete state.layouts[id]; delete state.freeText[id]; delete state.customLayers[id]; delete state.posterBrandOverrides[id];
    state.posterProfileIds[id]=DEFAULT_BRAND_PROFILE_ID;
    state.appliedCollectionColor=null;
    pruneBrandProfiles();
    mountCurrentPoster(); openPanel('content'); updateHeroBrandCard();
    saveState(true);
    showToast('Only this poster was reset. Your other posters and Brand Guidelines were kept.');
  }
  async function resetEverything() {
    const confirmed=await requestAppConfirmation('Reset everything?','All 12 posters and Brand Guidelines will return to their original defaults. Saved uploads will be removed from this device. This cannot be undone.','Reset everything',true);
    if (!confirmed) return;
    const fresh=makeInitialState();
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state,fresh);
    currentTemplateId=TEMPLATES[0].id; selectedLayer=null; manualZoom=null;
    buildGallery(); updateBrandPanel(); updateGuidelinesPanel(); updateHeroBrandCard();
    if (!studioScreen.hidden) mountCurrentPoster();
    saveState(true);
    showToast('All posters and Brand Guidelines were reset.');
  }

  function syncCanvasScale() {
    if (!canvasViewport || !canvasWrap || studioScreen.hidden) return;
    const width=Math.max(240,canvasViewport.clientWidth-28);
    const height=Math.max(80,canvasViewport.clientHeight-28);
    const fit=Math.min(width/POSTER_W,height/POSTER_H,.94);
    canvasScale=Math.max(.06,Math.min(manualZoom ?? fit,1.2));
    canvasSize.style.width=`${POSTER_W*canvasScale}px`;
    canvasSize.style.height=`${POSTER_H*canvasScale}px`;
    canvasWrap.style.transform=`scale(${canvasScale})`;
    $('#zoom-readout').textContent=manualZoom?`${Math.round(canvasScale*100)}%`:'Fit';
    requestAnimationFrame(fitSelection);
  }

  function createCustomImage(dataUrl,name='Added image') {
    const img=new Image();
    img.onload=() => {
      const ratio=img.naturalWidth && img.naturalHeight ? img.naturalWidth/img.naturalHeight : 1;
      const width=Math.min(500,Math.max(180,ratio>=1?420:300));
      const height=width/Math.max(.2,ratio);
      const layer={id:makeId(),name:name.replace(/\.[^.]+$/,'').slice(0,40)||'Added image',type:'image',src:dataUrl,x:Math.round((POSTER_W-width)/2),y:Math.round((POSTER_H-height)/2),width,height,scale:1,rotate:0,opacity:1,visible:true,fontFamily:'Fraunces',fontSize:48,color:'#613321',textAlign:'left',fontWeight:'600',fontStyle:'normal'};
      state.customLayers[currentTemplateId].push(layer);
      const node=renderOneCustomLayer(currentPoster,layer,false); selectLayer(`custom:${layer.id}`,node); saveState(); showToast('Image added as a movable layer.');
    };
    img.onerror=()=>showToast('That image did not open. Try a PNG, JPG, WebP or SVG.');
    img.src=dataUrl;
  }

  function sanitizeSvg(text) {
    const doc=new DOMParser().parseFromString(text,'image/svg+xml');
    const svg=doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase()!=='svg' || doc.querySelector('parsererror')) throw new Error('That SVG is not valid.');
    doc.querySelectorAll('script,foreignObject,iframe,object,embed,link,audio,video,style').forEach(node=>node.remove());
    doc.querySelectorAll('*').forEach(node=>[...node.attributes].forEach(attr=>{
      const name=attr.name.toLowerCase(), value=attr.value.trim();
      if (name.startsWith('on')) { node.removeAttribute(attr.name); return; }
      if (['href','xlink:href','src'].includes(name) && !value.startsWith('#') && !/^data:image\/(?:png|jpeg|webp);base64,/i.test(value)) node.removeAttribute(attr.name);
      if (name==='style' || /url\(/i.test(value)) {
        const safe=value.replace(/url\(([^)]+)\)/gi,(match,raw)=>{
          const target=raw.trim().replace(/^['"]|['"]$/g,'');
          return target.startsWith('#') || /^data:image\/(?:png|jpeg|webp);base64,/i.test(target) ? match : 'none';
        });
        node.setAttribute(attr.name,safe);
      }
    }));
    if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
    return new XMLSerializer().serializeToString(svg);
  }

  function base64Utf8(text) {
    const bytes=new TextEncoder().encode(text); let binary='';
    for (let offset=0;offset<bytes.length;offset+=0x8000) binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
    return btoa(binary);
  }

  function readUpload(file) {
    return new Promise((resolve,reject) => {
      if (!file) return reject(new Error('No file selected.'));
      if (file.size>3*1024*1024) return reject(new Error('Please choose an image under 3 MB so it can stay saved locally.'));
      const ext=file.name.toLowerCase().split('.').pop();
      const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml'};
      const mime=types[ext] || (Object.values(types).includes(file.type)?file.type:null);
      if (!mime) return reject(new Error('Use a PNG, JPG, WebP, or SVG image.'));
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error('That image could not be read.'));
      reader.onload=()=>{
        try {
          let data;
          if (mime==='image/svg+xml') data=`data:image/svg+xml;base64,${base64Utf8(sanitizeSvg(String(reader.result||'')))}`;
          else data=String(reader.result||'');
          const probe=new Image();
          probe.onload=()=>resolve({data,name:file.name});
          probe.onerror=()=>reject(new Error('That image did not open. Try another file.'));
          probe.src=data;
        } catch(error) { reject(error); }
      };
      if (mime==='image/svg+xml') reader.readAsText(file); else reader.readAsDataURL(file);
    });
  }

  async function handleLogoUpload(file) {
    try {
      const {data}=await readUpload(file);
      if (pendingLogoScope==='guidelines') {
        state.guidelines.logo=data;
        updateGuidelinesPanel(); saveState();
        showToast('Logo saved in Brand Guidelines. Apply the profile when you are ready.');
      } else {
        ensureTemplateState(currentTemplateId);
        state.posterBrandOverrides[currentTemplateId].logo=data;
        renderPosterLogos(currentTemplateId); updateBrandPanel();
        if (selectedLayer?.key==='logo') showLayerProperties(selectedLayer.node,'logo');
        saveState(); showToast('Logo updated on this poster only.');
      }
    } catch(error) { showToast(error.message || 'The logo did not load.'); }
  }

  async function handleImageUpload(file) {
    try {
      const {data,name}=await readUpload(file);
      if (pendingImageAction==='replace') {
        if (!selectedLayer) { createCustomImage(data,name); return; }
        const {key,node}=selectedLayer;
        if (key==='logo') { state.posterBrandOverrides[currentTemplateId].logo=data; renderPosterLogos(currentTemplateId); updateBrandPanel(); showLayerProperties(node,key); saveState(); showToast('Logo replaced on this poster only.'); }
        else if (key==='art') {
          state.artOverrides[currentTemplateId]=data;
          const img=$('img',node); if (img) { img.src=data; img.style.removeProperty('filter'); }
          saveState(); showToast('Illustration replaced. It remains separate from the poster surface.');
        } else if (key==='decoration') {
          state.decorationOverrides[currentTemplateId]=data;
          const img=node.tagName==='IMG'?node:$('img',node);
          if (img) { img.src=data; img.style.removeProperty('filter'); }
          saveState(); showToast('Card illustration replaced independently.');
        } else if (key==='qr') {
          state.qrOverrides[currentTemplateId]=data;
          node.src=data;
          saveState(); showToast('QR code replaced independently from the poster artwork.');
        } else if (key.startsWith('custom:')) {
          const layer=state.customLayers[currentTemplateId].find(x=>`custom:${x.id}`===key);
          if (layer) { layer.type='image'; layer.src=data; layer.name=name.replace(/\.[^.]+$/,'').slice(0,40)||'Added image'; }
          const replacement=renderOneCustomLayer(currentPoster,layer,false); node.remove(); selectLayer(`custom:${layer.id}`,replacement); saveState();
        } else createCustomImage(data,name);
      } else createCustomImage(data,name);
    } catch(error) { showToast(error.message || 'The image did not load.'); }
    finally { $('#image-file').value=''; }
  }

  function setGuidelineValue(key,value) {
    if (['shop','footer','brandLine'].includes(key)) state.guidelines[key]=safeText(String(value??''),FIELD_LIMITS[key]);
    else if (key==='logoFit') state.guidelines.logoFit=LOGO_FITS.has(value)?value:'contain';
    else if (key==='logoShape') state.guidelines.logoShape=LOGO_SHAPES.has(value)?value:'circle';
    updateGuidelinesPanel(); saveState();
  }
  function removePosterLogo(id=currentTemplateId) {
    ensureTemplateState(id);
    state.posterBrandOverrides[id].logo=null;
    renderPosterLogos(id);
    if (id===currentTemplateId) updateBrandPanel();
    if (selectedLayer?.key==='logo') showLayerProperties(selectedLayer.node,'logo');
    saveState(true);
    showToast('Logo removed from this poster only. Brand Guidelines are unchanged.');
  }
  function removeGuidelineLogo() {
    state.guidelines.logo=null;
    updateGuidelinesPanel(); saveState();
    showToast('Logo removed from Brand Guidelines. Posters remain unchanged until you apply them.');
  }

  function activateTemplateFields() {
    $('#template-fields').addEventListener('input',event=>{
      const input=event.target.closest('[data-template-field]'); if (!input) return;
      setField(input.dataset.templateField,input.value,currentTemplateId);
    });
    $('#brand-name-input').addEventListener('input',event=>setField('shop',event.target.value));
    $('#brand-footer-input').addEventListener('input',event=>setField('footer',event.target.value));
    $('#brand-line-input').addEventListener('input',event=>setField('brandLine',event.target.value));
    $('#guideline-shop-input').addEventListener('input',event=>setGuidelineValue('shop',event.target.value));
    $('#guideline-footer-input').addEventListener('input',event=>setGuidelineValue('footer',event.target.value));
    $('#guideline-line-input').addEventListener('input',event=>setGuidelineValue('brandLine',event.target.value));
    $('#guideline-logo-fit').addEventListener('change',event=>setGuidelineValue('logoFit',event.target.value));
    $('#guideline-logo-shape').addEventListener('change',event=>setGuidelineValue('logoShape',event.target.value));
    $('#layer-logo-fit').addEventListener('change',event=>changeLayerProperty('logoFit',event.target.value));
    $('#layer-logo-shape').addEventListener('change',event=>changeLayerProperty('logoShape',event.target.value));
    $('#layer-text-value').addEventListener('input',event=>selectedText(event.target.value));
    $('#layer-font').addEventListener('change',event=>changeLayerProperty('fontFamily',event.target.value));
    $('#layer-size').addEventListener('input',event=>{ $('#layer-size-value').textContent=`${event.target.value}px`; changeLayerProperty('fontSize',event.target.value); });
    $('#layer-align').addEventListener('change',event=>changeLayerProperty('textAlign',event.target.value));
    $('#layer-width').addEventListener('input',event=>changeLayerProperty('width',event.target.value));
    $('#layer-height').addEventListener('input',event=>changeLayerProperty('height',event.target.value));
    $('#layer-scale').addEventListener('input',event=>{ $('#layer-scale-value').textContent=`${Math.round(Number(event.target.value)*100)}%`; changeLayerProperty('scale',event.target.value); });
    $('#layer-rotate').addEventListener('input',event=>{ $('#layer-rotate-value').textContent=`${event.target.value}°`; changeLayerProperty('rotate',event.target.value); });
    $('#rotate-left').addEventListener('click',()=>rotateSelectedBy(-15));
    $('#rotate-right').addEventListener('click',()=>rotateSelectedBy(15));
    $('#rotate-reset').addEventListener('click',()=>changeLayerProperty('rotate',0));
    $('#layer-opacity').addEventListener('input',event=>{ $('#layer-opacity-value').textContent=`${Math.round(Number(event.target.value)*100)}%`; changeLayerProperty('opacity',event.target.value); });
    $('#toggle-bold').addEventListener('click',()=>{
      if (!selectedLayer) return;
      const active=$('#toggle-bold').getAttribute('aria-pressed')==='true';
      const next=active?'500':'800'; $('#toggle-bold').setAttribute('aria-pressed',String(!active)); changeLayerProperty('fontWeight',next); showLayerProperties(selectedLayer.node,selectedLayer.key);
    });
    $('#toggle-italic').addEventListener('click',()=>{
      if (!selectedLayer) return;
      const active=$('#toggle-italic').getAttribute('aria-pressed')==='true';
      const next=active?'normal':'italic'; $('#toggle-italic').setAttribute('aria-pressed',String(!active)); changeLayerProperty('fontStyle',next); showLayerProperties(selectedLayer.node,selectedLayer.key);
    });
  }

  function setupEvents() {
    $('#brand-home').addEventListener('click',event=>{event.preventDefault();returnToGallery();});
    $('#open-brand-guidelines').addEventListener('click',openBrandGuidelines);
    $('#brand-guidelines-back').addEventListener('click',returnToGallery);
    $('#apply-guidelines').addEventListener('click',applyGuidelinesToAll);
    $('#reset-everything').addEventListener('click',resetEverything);
    $('#header-back').addEventListener('click',returnToGallery);
    $('#back-to-gallery').addEventListener('click',returnToGallery);
    $('#header-export').addEventListener('click',exportPng);
    $('#export-all-posters').addEventListener('click',exportAllPosters);
    $('#previous-poster').addEventListener('click',()=>selectAdjacent(-1));
    $('#next-poster').addEventListener('click',()=>selectAdjacent(1));
    $('#reset-poster-top').addEventListener('click',resetCurrentPoster);
    $('#restore-poster').addEventListener('click',resetCurrentPoster);
    $('#use-guidelines-on-poster').addEventListener('click',()=>applyGuidelinesToPoster(currentTemplateId));
    $('#toggle-sidebar').addEventListener('click',()=>{
      if (matchMedia('(max-width:760px)').matches) {
        previewCollapsed=!previewCollapsed;
        studioLayout.classList.toggle('is-preview-collapsed',previewCollapsed);
      } else {
        sidebarCollapsed=!sidebarCollapsed;
        studioLayout.classList.toggle('is-sidebar-collapsed',sidebarCollapsed);
      }
      syncStudioToggle(); requestAnimationFrame(syncCanvasScale);
    });
    $('#zoom-out').addEventListener('click',()=>{manualZoom=Math.max(.06,(manualZoom??canvasScale)-.08);syncCanvasScale();});
    $('#zoom-in').addEventListener('click',()=>{manualZoom=Math.min(1.2,(manualZoom??canvasScale)+.08);syncCanvasScale();});
    $('#template-search').addEventListener('input',()=>{searchTerm=searchInput.value;filterGallery();});
    $('#clear-filters').addEventListener('click',()=>{activeCategory='All posters';searchTerm='';searchInput.value='';filterGallery();});
    filterList.addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button)return;activeCategory=button.dataset.category;filterGallery();});
    templateGrid.addEventListener('click',event=>{const button=event.target.closest('[data-open-template]');if(button)openStudio(button.dataset.openTemplate);});
    templateGrid.addEventListener('keydown',event=>{const trigger=event.target.closest('[data-open-template][role="button"]');if(trigger&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openStudio(trigger.dataset.openTemplate);}});
    $$('[data-panel-tab]').forEach(button=>button.addEventListener('click',()=>openPanel(button.dataset.panelTab)));
    $('#logo-trigger').addEventListener('click',()=>{pendingLogoScope='poster';$('#logo-file').click();});
    $('#remove-logo').addEventListener('click',()=>removePosterLogo(currentTemplateId));
    $('#guideline-logo-trigger').addEventListener('click',()=>{pendingLogoScope='guidelines';$('#logo-file').click();});
    $('#guideline-remove-logo').addEventListener('click',removeGuidelineLogo);
    $('#logo-file').addEventListener('change',event=>{const file=event.target.files?.[0];if(file)handleLogoUpload(file);event.target.value='';});
    $('#add-text').addEventListener('click',addTextLayer);
    $('#add-image-trigger').addEventListener('click',()=>{pendingImageAction='add';$('#image-file').click();});
    $('#replace-image-trigger').addEventListener('click',()=>{
      if (selectedLayer?.key==='logo') { pendingLogoScope='poster'; $('#logo-file').click(); }
      else { pendingImageAction='replace'; $('#image-file').click(); }
    });
    $('#remove-selected-logo').addEventListener('click',()=>removePosterLogo(currentTemplateId));
    $('#image-file').addEventListener('change',event=>{const file=event.target.files?.[0];if(file)handleImageUpload(file);});
    $('#duplicate-layer').addEventListener('click',duplicateSelectedLayer);
    $('#delete-layer').addEventListener('click',deleteSelectedLayer);
    $('#toggle-layer-visibility').addEventListener('click',toggleSelectedVisibility);
    $('#move-layer-up').addEventListener('click',()=>reorderSelectedLayer(1));
    $('#move-layer-down').addEventListener('click',()=>reorderSelectedLayer(-1));
    $('#zoom-readout').addEventListener('click',()=>{manualZoom=null;syncCanvasScale();});
    window.addEventListener('resize',()=>{if(!galleryScreen.hidden)fitThumbnails();if(!studioScreen.hidden){syncStudioToggle();syncCanvasScale();}});
    window.addEventListener('pagehide',flushSaveState);
    window.addEventListener('keydown',event=>{
      const target=event.target;
      const typing=target instanceof HTMLElement && (target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (event.key==='/'&&!typing&&galleryScreen.hidden===false){event.preventDefault();searchInput.focus();}
      if (event.key==='Escape'&&!typing&&(!studioScreen.hidden||!brandScreen.hidden)) returnToGallery();
      if ((event.key==='Delete'||event.key==='Backspace')&&!typing&&!studioScreen.hidden&&selectedLayer?.key!=='background') deleteSelectedLayer();
    });
  }

  function selectAdjacent(direction) {
    const index=TEMPLATES.findIndex(t=>t.id===currentTemplateId);
    const next=(index+direction+TEMPLATES.length)%TEMPLATES.length;
    openStudio(TEMPLATES[next].id);
  }

  async function exportPng() {
    if (exporting) return;
    flushSaveState();
    if (!window.htmlToImage?.toPng) { showToast('The PNG exporter is missing. Reopen the complete studio folder.'); return; }
    exporting=true;
    const button=$('#header-export'); const old=button.innerHTML;
    button.disabled=true; button.textContent='Preparing…';
    const overlay=$('.selection-outline',currentPoster);
    const oldDisplay=overlay?.style.display;
    if (overlay) overlay.style.display='none';
    currentPoster.querySelectorAll('[contenteditable="true"]').forEach(node=>node.blur());
    try {
      await document.fonts.ready;
      const images=$$('img',currentPoster);
      await Promise.all(images.map(img=>img.complete?Promise.resolve():img.decode().catch(()=>{})));
      await Promise.all(images.map(img=>posterArtReady.get(img)||Promise.resolve()));
      const fontEmbedCSS=$('#offline-font-faces')?.textContent || '';
      const png=await window.htmlToImage.toPng(currentPoster,{width:POSTER_W,height:POSTER_H,pixelRatio:1,backgroundColor:getPosterSurfaceColor(currentTemplateId,currentPoster),fontEmbedCSS});
      const name=`the-mane-edit-${currentTemplateId}.png`;
      const link=document.createElement('a'); link.download=name; link.href=png; document.body.appendChild(link); link.click(); link.remove();
      showToast('Your 1080 × 1350 PNG is ready.',2800,'success');
    } catch(error) {
      console.error('Salon Kit PNG export failed:',error);
      showToast('PNG export did not work. Try again, or use a smaller uploaded image.',4000,'error');
    } finally {
      if (overlay) overlay.style.display=oldDisplay||'';
      button.disabled=false; button.innerHTML=old; exporting=false; fitSelection();
    }
  }

  const ZIP_CRC_TABLE=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}return table;})();
  function zipCrc32(bytes) { let crc=0xFFFFFFFF; for (const byte of bytes) crc=ZIP_CRC_TABLE[(crc^byte)&0xFF]^(crc>>>8); return (crc^0xFFFFFFFF)>>>0; }
  function pngDataUrlToBytes(dataUrl) {
    const comma=dataUrl.indexOf(','); if (comma<0) throw new Error('A poster PNG could not be prepared.');
    const binary=atob(dataUrl.slice(comma+1)),bytes=new Uint8Array(binary.length);
    for (let offset=0;offset<binary.length;offset+=0x8000) for (let i=offset;i<Math.min(binary.length,offset+0x8000);i++) bytes[i]=binary.charCodeAt(i);
    return bytes;
  }
  function makeStoredZip(entries) {
    const encoder=new TextEncoder(),localParts=[],directoryParts=[],now=new Date();
    const time=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2);
    const date=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
    let localOffset=0,directorySize=0;
    for (const entry of entries) {
      const name=encoder.encode(entry.name),bytes=entry.bytes,crc=zipCrc32(bytes);
      const local=new Uint8Array(30),lv=new DataView(local.buffer);
      lv.setUint32(0,0x04034B50,true); lv.setUint16(4,20,true); lv.setUint16(6,0x0800,true); lv.setUint16(8,0,true);
      lv.setUint16(10,time,true); lv.setUint16(12,date,true); lv.setUint32(14,crc,true); lv.setUint32(18,bytes.length,true); lv.setUint32(22,bytes.length,true); lv.setUint16(26,name.length,true); lv.setUint16(28,0,true);
      localParts.push(local,name,bytes);
      const central=new Uint8Array(46),cv=new DataView(central.buffer);
      cv.setUint32(0,0x02014B50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true); cv.setUint16(8,0x0800,true); cv.setUint16(10,0,true);
      cv.setUint16(12,time,true); cv.setUint16(14,date,true); cv.setUint32(16,crc,true); cv.setUint32(20,bytes.length,true); cv.setUint32(24,bytes.length,true);
      cv.setUint16(28,name.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true); cv.setUint16(34,0,true); cv.setUint16(36,0,true); cv.setUint32(38,0,true); cv.setUint32(42,localOffset,true);
      directoryParts.push(central,name); directorySize+=central.length+name.length; localOffset+=local.length+name.length+bytes.length;
    }
    const end=new Uint8Array(22),ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054B50,true); ev.setUint16(4,0,true); ev.setUint16(6,0,true); ev.setUint16(8,entries.length,true); ev.setUint16(10,entries.length,true);
    ev.setUint32(12,directorySize,true); ev.setUint32(16,localOffset,true); ev.setUint16(20,0,true);
    return new Blob([...localParts,...directoryParts,end],{type:'application/zip'});
  }
  function downloadBlob(blob,filename) {
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url; link.download=filename; link.style.display='none'; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  async function exportAllPosters() {
    if (exporting||activeAppDialog) return;
    if (!window.htmlToImage?.toPng) { showToast('The PNG exporter is missing. Reopen the complete studio folder.',4000,'error'); return; }
    exporting=true; batchExportCancelled=false;
    const button=$('#export-all-posters'); button.disabled=true; button.setAttribute('aria-busy','true');
    const host=document.createElement('div'); host.className='batch-export-host'; host.setAttribute('aria-hidden','true');
    host.style.cssText=`position:fixed;left:0;top:0;width:${POSTER_W}px;height:${POSTER_H}px;overflow:hidden;pointer-events:none;opacity:0.001;z-index:-10;contain:strict;`;
    const entries=[];
    try {
      currentPoster?.querySelectorAll('[contenteditable="true"]').forEach(node=>node.blur()); flushSaveState();
      const dialogDecision=openAppDialog({title:'Export all posters',message:'Preparing all 12 designs as full-resolution PNGs. Your saved posters will not be changed.',kicker:'BATCH EXPORT',mode:'progress'});
      document.body.appendChild(host);
      await document.fonts.ready;
      const fontEmbedCSS=$('#offline-font-faces')?.textContent||'';
      for (let index=0;index<TEMPLATES.length;index++) {
        if (batchExportCancelled) break;
        const template=TEMPLATES[index];
        updateAppDialogProgress(index/TEMPLATES.length*88,`Preparing ${index+1} of ${TEMPLATES.length} · ${template.title}`);
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
        const poster=createPosterNode(template,false); $('.selection-outline',poster)?.remove();
        poster.querySelectorAll('img').forEach(img=>{img.loading='eager';img.decoding='async';});
        host.appendChild(poster);
        const posterImages=$$('img',poster);
        await Promise.all(posterImages.map(img=>img.complete?Promise.resolve():img.decode().catch(()=>{})));
        await Promise.all(posterImages.map(img=>posterArtReady.get(img)||Promise.resolve()));
        const dataUrl=await window.htmlToImage.toPng(poster,{width:POSTER_W,height:POSTER_H,pixelRatio:1,backgroundColor:getPosterSurfaceColor(template.id,poster),fontEmbedCSS});
        entries.push({name:`the-mane-edit-${template.id}.png`,bytes:pngDataUrlToBytes(dataUrl)});
        poster.remove();
        updateAppDialogProgress((index+1)/TEMPLATES.length*88,`${index+1} of ${TEMPLATES.length} posters ready`);
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
      }
      if (batchExportCancelled) { closeAppDialog(false); showToast('Export cancelled. Your posters were not changed.'); return; }
      updateAppDialogProgress(93,'Packing your PNG files into one ZIP…');
      $('#app-modal-message').textContent='Each poster will be a separate 1080 × 1350 PNG inside the download.';
      await new Promise(resolve=>setTimeout(resolve,40));
      const zip=makeStoredZip(entries);
      updateAppDialogProgress(100,'Ready to download');
      showAppDialogReady('Your poster ZIP is ready',`Your ${entries.length} full-resolution PNGs are packaged together. Download the ZIP to save the complete set.`,'Download ZIP');
      const shouldDownload=await dialogDecision;
      if (!shouldDownload) { showToast('The ZIP was not downloaded. Your posters are unchanged.'); return; }
      downloadBlob(zip,'the-mane-edit-all-12-posters.zip');
      showToast(`Exported all ${entries.length} posters as PNG files in one ZIP.`,4500,'success');
    } catch(error) {
      console.error('Salon Kit batch export failed:',error);
      if (activeAppDialog?.mode==='progress') closeAppDialog(true);
      showToast('Export all did not finish. Your posters are unchanged; try again.',4500,'error');
    } finally {
      host.remove(); button.disabled=false; button.removeAttribute('aria-busy'); exporting=false;
    }
  }

  function setupInstallButton() {
    const button=$('#install-pwa');
    const standalone=matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
    if (!button) return;
    button.hidden=standalone;
    button.addEventListener('click',async()=>{
      if (!deferredInstallPrompt) {
        const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
        showToast(isIOS?'On iPhone or iPad: open this page in Safari, tap Share, then Add to Home Screen.':'Open your browser menu and choose Install app or Add to Home screen.',6500);
        return;
      }
      const promptEvent=deferredInstallPrompt;
      deferredInstallPrompt=null; button.disabled=true;
      try {
        await promptEvent.prompt();
        const choice=await promptEvent.userChoice;
        button.disabled=false;
        if (choice?.outcome==='accepted') { button.hidden=true; showToast('Salon Kit is installed.'); }
      } catch (_) { button.disabled=false; showToast('Use your browser menu to install Salon Kit.'); }
    });
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault(); deferredInstallPrompt=event;
      button.classList.add('is-install-ready');
    });
    window.addEventListener('appinstalled',()=>{
      deferredInstallPrompt=null; button.hidden=true; showToast('Salon Kit is installed.');
    });
  }

  function registerPwa() {
    if (!('serviceWorker' in navigator) || location.protocol==='file:') return;
    navigator.serviceWorker.register('./service-worker.js',{scope:'./'}).catch(()=>{});
  }

  function init() {
    setupAppDialogEvents(); setupAppFieldPickers(); setupEvents(); setupInstallButton(); activateTemplateFields(); buildGallery(); updateBrandPanel(); updateGuidelinesPanel(); updateHeroBrandCard(); renderPosterLogos(); setupAppHistory(); registerPwa();
    const observer=('ResizeObserver' in window) ? new ResizeObserver(()=>{if(!galleryScreen.hidden)fitThumbnails();if(!studioScreen.hidden){syncCanvasScale();fitSelection();}}) : null;
    if (observer) { observer.observe(canvasViewport); observer.observe(templateGrid); }
    window.addEventListener('load',()=>{if(!galleryScreen.hidden)fitThumbnails();if(!studioScreen.hidden)syncCanvasScale();});
    document.fonts.ready.then(()=>{$$('.mane-field').forEach(fitManeFieldText);if(!galleryScreen.hidden)fitThumbnails();if(!studioScreen.hidden)syncCanvasScale();});
    if (!storageAvailable) setSaveLabel('Edits stay in this tab');
    else saveState(true);
  }

  window.maneEditStudio=Object.freeze({
    templates:TEMPLATES,
    get state(){return state;},
    openPoster:openStudio,
    showGallery,
    exportPng,
    exportAllPosters
  });
  init();
})();
