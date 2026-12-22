import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, ShaderMaterial, Vector2,
  LatheGeometry, Shape, ShapeGeometry, CanvasTexture, DoubleSide, AdditiveBlending
} from "../vendor/three.js";

// The optic points along local +Z. Profile coordinates are (radius, axial distance).
const tau = Math.PI * 2;
const vertexShader = `
  varying vec3 local, normalView, eye;
  void main() {
    local = position;
    normalView = normalMatrix * normal;
    vec4 pos = modelViewMatrix * vec4(position,1.);
    eye = -pos.xyz;
    gl_Position = projectionMatrix * pos;
  }`;

const studio = `
  varying vec3 local, normalView, eye;
  uniform float kind;
  uniform sampler2D printMap;
  float sq(float x) { return x*x; }
  float peak(float x, float width) { return exp(-sq(x/width)); }
  float windowLight(float p, float size, float falloff) {
    return 1. - smoothstep(size, size + falloff, abs(p));
  }
  float noise(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  // Reflected light from the overhead softbox and the two strip lights.
  vec3 lighting(vec3 r, float blur) {
    float sky = r.y + .22*r.x;
    float key = windowLight(sky-.69,.16,.065+blur) * smoothstep(-.14,.38,-r.x);
    float edge = peak(sky-.88,.026+blur*.38);
    float fill = peak(r.y-.19*r.z-.17,.20+blur) * smoothstep(.0,.5,-r.x);
    float red = peak(r.y-.19*r.x+.48,.095+blur) * smoothstep(-.4,.5,-r.z+.34);
    float kicker = peak(r.y-.10,.06+blur) * smoothstep(.14,.64,r.x);
    return vec3(.68,.94,.84)*(key*.81+edge*.84+fill*.32)
      + vec3(.25,.59,.47)*max(0.,r.y)*.26
      + vec3(1.,.055,.018)*(red*.97+kicker*.95)
      + vec3(.32,.42,.39)*peak(sky+.92,.05+blur);
  }
`;

const metalShader = studio + `
  void main() {
    vec3 N = normalize(normalView);
    vec3 V = normalize(eye);
    vec3 R = reflect(-V,N);
    float rim = pow(1.-abs(dot(V,N)),3.);
    float r = length(local.xy);
    float a = atan(local.y,local.x);
    float z = local.z;
    float tooth = a * 152.;
    float ridge = smoothstep(-.52,.25,cos(tooth));

    float faceLight = .36 + .64*smoothstep(-.88,.98,local.y-local.x*.33);
    float top = smoothstep(-.8,.93,local.y/r);
    float spec = .31;
    vec3 color = vec3(.076,.102,.094)*faceLight;
    vec3 reflection = lighting(R,.105);
    if(kind == 1.) { // green anodized metal
      color = vec3(.047,.155,.119)*(.36+top*.86);
      spec=.59;
      reflection *= vec3(.87,1.,.89);
    } else if(kind == 2.) { // turned aluminium
      color=vec3(.12,.155,.146)*faceLight;
      reflection=lighting(R,.027);
      spec=.93;
    } else if(kind == 3.) { // focus grip, with fluted sides
      color=vec3(.063,.091,.083)*(.5+top);
      float glint = peak(sin(tooth)-.76,.23)*step(0.,cos(tooth));
      color += vec3(.43,.54,.51)*glint*(.12+.55*top);
      spec=.39;
      color += reflection*spec*.84;
      color *= .17+.71*ridge;
      spec=0.;
    } else if(kind == 4.) {
      color = vec3(.79,.033,.044)*(.42+.58*top);
      reflection = vec3(1.,.32,.22)*length(reflection);
      spec=.91;
    } else if(kind == 5.) { // recessed light baffles
      color = vec3(.023,.037,.034)*faceLight;
      spec=.19;
    } else if(kind == 6.) {
      vec4 ink = texture2D(printMap,local.xy*.5+.5);
      color += vec3(.042,.049,.047)*faceLight;
      color = mix(color,ink.rgb*(.57+faceLight*.53),ink.a);
      spec=.046;
    } else if(kind == 7.) {
      vec4 ink = texture2D(printMap,vec2(fract(.5+(a-3.14159)/6.283185), (z+.98)/.29));
      color = mix(color,ink.rgb*(.58+faceLight*.56),ink.a);
      spec=.27;
    } else if(kind == 8.) { // diaphragm
      float t = atan(local.y,local.x);
      float d = smoothstep(.0,.59,mod(t+.31+1.73*(r-.2),.628318));
      color=vec3(.133,.196,.173)*(.19+.72*d)*(.56+.44*faceLight);
      spec=.012;
    }
    color += reflection * spec;
    color += (kind==5. ? .025 : .066) * vec3(.65,.92,.84)*top*rim;
    float red = peak((local.y+.37*local.x)/max(.01,r)+.56,.24);
    color += vec3(1.,.055,.014)*red*(.036+rim*.55)*smoothstep(.5,.85,r);
    float grain = noise(gl_FragCoord.xy) - .5;
    color += grain*(.018+.036*length(color)) + .005*sin((r+z)*1530.);
    if(kind==9.) color = vec3(.004,.011,.01);
    gl_FragColor=vec4(color,1.);
  }`;

const glassShader = studio + `
  uniform float radius;
  void main() {
    vec3 V = normalize(eye);
    vec3 N = normalize(normalView);
    vec2 p=local.xy/radius;
    float r=length(p);
    vec3 R=reflect(-V,N);
    float a=atan(p.y,p.x);
    float b=1.-abs(dot(V,N));
    float flare=pow(.5+.5*sin(a-.57),3.);
    float edge=peak(r-.92,.075);
    vec3 c = vec3(.006,.041,.029)*(.15+r*r);
    if(kind==0.) {
      c += vec3(.015,.165,.10)*peak(r-.866,.112)*flare;
      c += vec3(.05,.29,.24)*edge*(1.-flare)*.42;
      c += vec3(.1,.63,.39)*peak(r-.965,.008)*(.4+flare);
      c += vec3(.021,.034,.026)*peak(r-.57,.01);
      c += vec3(.6,.026,.014)*peak(r-.87,.038)*peak(a+.69,.4);
    } else if(kind==1.) {
      c += lighting(R,.015)*vec3(.081,.28,.165)*smoothstep(.23,1.,r);
      c += vec3(.026,.31,.237)*peak(r-.78,.1)*pow(1.-flare,4.);
      c += vec3(.255,.68,.43)*peak(r-.94,.017)*flare;
      c += vec3(.29,.58,.31)*peak(r-.988,.005)*(.35+flare);
      c += vec3(.14,.4,.5)*peak(length(p-vec2(-.22,.12))-.71,.016)*smoothstep(-.2,.8,p.y);
    } else {
      // Coated front element. The curved reflection moves with the view vector.
      vec2 uv = vec2(R.x*.78-R.y*.27,R.y*.91+R.x*.14);
      float key = windowLight(uv.y-.61,.104,.014)*windowLight(uv.x-.08,.31,.026);
      float strip = peak(uv.y-.75,.011)*windowLight(uv.x-.15,.38,.035);
      float soft = peak(uv.y-.6,.34)*peak(uv.x+.01,.49);
      c += vec3(.52,.95,.77)*(key*.34+strip*.53+soft*.13);
      c += vec3(.32,.62,.53)*peak(uv.y-.55,.046)*windowLight(uv.x-.2,.17,.02);
      c += vec3(.039,.14,.086)*peak(r-.85,.13)*flare;
      vec2 q=vec2(R.x*.88+R.y*.475-.25*R.z,R.y*.88-R.x*.475+.535-.04*R.z);
      float sheen=windowLight(q.x-.32,.204,.019)*windowLight(q.y-.113,.104,.03);
      float glint=windowLight(q.x-.31,.235,.016)*peak(q.y-.231,.007);
      c += vec3(.73,.95,.872)*(sheen*.41+glint*.76)*smoothstep(-.33,.46,p.y);
      c += vec3(.44,.66,.62)*peak(q.y-.122,.21)*peak(q.x-.26,.23)*.44;
      c += vec3(.61,.93,.76)*peak(q.x-.14,.009)*windowLight(q.y-.049,.159,.018)*.33;
      c += vec3(.24,.61,.43)*peak(uv.y+.68,.067)*windowLight(uv.x-.37,.28,.064)*.49;
      c += vec3(.08,.6,.4)*peak(r-.98,.012)*(.3+flare*.84);
      c += vec3(.87,.034,.018)*peak(uv.y+.41,.061)*smoothstep(.6,.92,uv.x)*.58;
      c += vec3(.42,.053,.023)*peak(a+.56,.45)*peak(r-.85,.045);
      c += vec3(.24,.44,.31)*pow(b,3.);
      c += vec3(.21,.54,.42)*peak(length(uv-vec2(.47,.33)),.026);
    }
    gl_FragColor = vec4(c,1.);
  }`;

function engravings(isFace, compact) {
  const canvas = document.createElement("canvas");
  canvas.width = compact ? 1024 : 2048;
  canvas.height = isFace ? canvas.width : canvas.width/16;
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width/2048,canvas.width/2048);
  ctx.textAlign = "center";
  ctx.fillStyle = "#d4e1d7";
  if (isFace) {
    ctx.translate(1024,1024);
    ctx.font = "bold 48px Arial";
    ctx.textBaseline = "middle";
    function arc(text, angle, direction) {
      [...text].forEach((ch,i) => {
        ctx.save();
        ctx.rotate(angle + direction*(i-(text.length-1)/2)*.047);
        ctx.translate(0,-915);
        if (direction<0) ctx.rotate(Math.PI);
        ctx.fillText(ch,0,0);
        ctx.restore();
      });
    }
    arc("WAHAJ   /   VISION OPTICS",0,1);
    arc("ASPHERICAL    1:1.4    50mm",Math.PI,-1);
    for (const x of [-915,915]) {
      ctx.beginPath();
      ctx.arc(x,0,12,0,tau);
      ctx.fillStyle=x<0?"#f42931":"#c5d2c9";
      ctx.fill();
    }
  } else {
    ctx.font = "28px Arial";
    for (let i=0; i<100; i++) {
      ctx.fillStyle = i===50?"#ff3227":"#d5dcd5";
      ctx.fillRect(i*20.48-1,5,i%5?1.5:3,i%5?15:32);
      if(i%5===0)ctx.fillText(["1.4","2","2.8","4","5.6","8","11","16","22","∞"][i/5%10], i*20.48,73);
    }
    ctx.fillRect(0,100,2048,2);
  }
  return new CanvasTexture(canvas);
}

function buildLens(compact) {
  const group = new Group();
  const segments = compact ? 112 : 224;
  const face = engravings(true,compact);
  const scale = engravings(false,compact);
  const metals = Array.from({length:10},(_,kind) => new ShaderMaterial({
    vertexShader,fragmentShader:metalShader,side:DoubleSide,
    uniforms:{kind:{value:kind}, printMap:{value:kind===7?scale:face}}
  }));
  function surface(points, material, flutes=false) {
    const geometry = new LatheGeometry(points.map(([r,z])=>new Vector2(r,z)),flutes?(compact?608:1216):segments);
    geometry.rotateX(Math.PI/2);
    if(flutes){
      const v=geometry.attributes.position;
      for(let i=0;i<v.count;i++){
        const x=v.getX(i), y=v.getY(i);
        const f=1+.0042*Math.cos(Math.atan2(y,x)*152);
        v.setXY(i,x*f,y*f);
      }
      geometry.computeVertexNormals();
    }
    const mesh=new Mesh(geometry,material);
    group.add(mesh);
    return mesh;
  }
  function ring(kind,r,z0,z1,bevel=.009){
    return surface([[r-bevel,z0],[r,z0+bevel],[r,z1-bevel],[r-bevel,z1],
      [r-.045,z1],[r-.045,z0],[r-bevel,z0]],metals[kind],kind===3);
  }
  // Rear barrel, grip, focus scale and forward retaining rings.
  surface([[0,-2.2],[.825,-2.2],[.923,-1.81],[.923,-.151],[.69,-.151],[.69,-.52],[0,-.52]],metals[5]);
  ring(2,.876,-2.16,-2.01);
  ring(1,.911,-2.01,-1.84);
  ring(3,.951,-1.83,-1.62);
  ring(1,.965,-1.606,-1.54);
  ring(2,.965,-1.53,-1.504);
  ring(3,.98,-1.49,-.995,.018);
  ring(7,.972,-.98,-.69,.012);
  ring(2,.985,-.68,-.658);
  ring(3,1,-.65,-.357,.014);
  ring(1,1,-.35,-.249);
  ring(4,1.005,-.246,-.208,.006);
  ring(1,1,-.205,-.095);
  ring(2,.998,-.089,-.066,.005);
  ring(1,.999,-.064,-.018);
  surface([[.999,-.029],[.998,-.014],[.983,0],[.96,0]],metals[2]);
  surface([[.967,-.005],[.961,-.012],[.832,-.012],[.826,-.0255]],metals[6]);
  ring(2,.827,-.056,-.02,.006);
  surface([[.824,-.035],[.79,-.11],[.777,-.134],[.72,-.17],[.638,-.29],[.546,-.38],[.44,-.4]],metals[5]);
  for(let i=0;i<9;i++) ring(i%4===0?2:5,.816-.0035*i,-.047-.009*i,-.04-.009*i,.002);
  for(let i=0;i<6;i++) ring(i===1?1:5,.773-.012*i,-.147-.012*i,-.138-.012*i,.003);
  ring(2,.702,-.233,-.215,.004);
  ring(1,.634,-.29,-.26);
  ring(2,.57,-.353,-.334,.004);
  ring(1,.524,-.382,-.365,.004);
  surface([[.51,-.49],[0,-.49]],metals[9]);
  const leaf=new Shape();
  leaf.moveTo(.187,-.113);
  leaf.quadraticCurveTo(.186,.204,-.23,.47);
  leaf.lineTo(.206,.563);
  leaf.lineTo(.555,.279);
  leaf.lineTo(.322,-.24);
  leaf.closePath();
  const bladeGeometry=new ShapeGeometry(leaf,20);
  const blades=[];
  for(let i=0;i<10;i++){
    const blade=new Mesh(bladeGeometry,metals[8]);
    blade.rotation.z=i*tau/10;
    blade.position.z=-.403-i*.0008;
    blades.push(blade);
    group.add(blade);
  }
  // Three separate spherical caps with additive, view-dependent reflections.
  function element(kind,radius,z,sag){
    const points=[];
    for(let i=32;i>=0;i--){
      const u=i/32;
      points.push([radius*u,z-sag*u*u]);
    }
    const glass=new ShaderMaterial({vertexShader,fragmentShader:glassShader,transparent:true,
      blending:AdditiveBlending,depthWrite:false,side:DoubleSide,forceSinglePass:true,
      uniforms:{kind:{value:kind},radius:{value:radius}}});
    surface(points,glass).renderOrder=kind+1;
  }
  element(0,.524,-.296,.081);
  element(1,.657,-.144,.138);
  element(2,.769,.025,.171);
  return {group,blades,dispose(){
    const geometries=new Set(), materials=new Set(metals);
    for(const m of group.children){geometries.add(m.geometry);materials.add(m.material);}
    for(const resource of [...geometries,...materials,face,scale]) resource.dispose();
  }};
}

export function mount(stage) {
  const intro = stage.closest(".work-intro");
  const action = document.querySelector(".explore");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
  if (!gl) return;
  const renderer = new WebGLRenderer({canvas,context:gl,alpha:true});
  const scene = new Scene();
  const camera = new PerspectiveCamera(16.8,1.2,.1,20);
  camera.position.z=8;
  const optic = buildLens(matchMedia("(max-width: 800px)").matches);
  scene.add(optic.group);
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const events=new AbortController();
  const on=(node,type,fn)=>node.addEventListener(type,fn,{signal:events.signal,passive:true});
  let visible=false, lost=false, frame=0, last=0, x=0, y=0, iris=0, tx=0, ty=0, target=0;
  let resized=true;
  function request(){
    if(!frame && visible && !lost && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function draw(time){
    frame=0;
    if(!visible || lost || document.hidden) return;
    if(resized){
      const w=stage.clientWidth;
      const dpr=Math.min(devicePixelRatio, w<560?1.6:1.5,1440/w);
      renderer.setSize(Math.round(w*dpr),Math.round(w*dpr/1.2),false);
      resized=false;
    }
    const k=1-Math.exp(-Math.min(48,time-last)/120);
    last=time;
    if(reduce.matches) x=y=iris=tx=ty=target=0;
    x+=(tx-x)*k; y+=(ty-y)*k; iris+=(target-iris)*k;
    optic.group.rotation.set(.215+y*.052,.60+x*.085,-.115,"YXZ");
    optic.group.position.set(.147,-.076,0);
    optic.blades.forEach((blade,i)=>{
      const angle=tau*i/optic.blades.length;
      blade.position.x=Math.cos(angle)*iris*.069;
      blade.position.y=Math.sin(angle)*iris*.069;
      blade.rotation.z=angle+iris*.17;
    });
    renderer.render(scene,camera);
    if(!lost && !canvas.isConnected) stage.append(canvas);
    if(Math.max(Math.abs(tx-x),Math.abs(ty-y),Math.abs(target-iris))>.001) request();
  }
  const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting; request();});
  observer.observe(stage);
  const resize=new ResizeObserver(()=>{resized=true;request();});
  resize.observe(stage);
  on(intro,"pointermove",e=>{
    if(reduce.matches || e.pointerType==="touch" || !visible) return;
    const bounds=intro.getBoundingClientRect();
    tx=e.clientX/bounds.width*2-1;
    ty=(e.clientY-bounds.top)/bounds.height*2-1;
    request();
  });
  on(intro,"pointerleave",()=>{tx=ty=0;request();});
  for (const type of ["pointerenter","pointerleave","focus","blur"]) on(action,type,()=>{
    target=action.matches(":focus-visible,:hover")?1:0;request();
  });
  on(reduce,"change",request);
  on(document,"visibilitychange",request);
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();lost=true;canvas.remove();
  },{signal:events.signal});
  on(canvas,"webglcontextrestored",()=>{lost=false;resized=true;request();});
  on(window,"pagehide",e=>{
    if(e.persisted) return;
    events.abort();observer.disconnect();resize.disconnect();cancelAnimationFrame(frame);
    optic.dispose();renderer.dispose();canvas.remove();
  });
}
