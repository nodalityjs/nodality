/*!
 * nodality v1.7.0
 * (c) 2026 Filip Vabrousek
 * License: MIT
 */

import {Animator} from "./animator.js";


import { toObjectSource, jsString } from "../lib/codegen.js";
import { keyPattern } from "../lib/codegen.js";
class Link extends Animator {
	constructor(text, link, stopEM){
		super();
		this.link = link;
		this.text = text;
		this.code = [];
		this.css = [];
		this.elCSS = [];
		this.html = [];

	//	alert(link);
		// // // console.log(link); // 
		
		this.res = null;
		this.stopEM = stopEM; // DEVELOPMENT
		this.setup();
		this.inlineBlock(); // auto set ??


this.res.addEventListener("click", (e) => {
      const raw = this.link || this.res.getAttribute("href");
      if (!raw) return;

      // ✅ normalize again just in case
      const url = new URL(raw, window.location.href).href;


const isExternal = /^https?:\/\//i.test(url);
const isAnchor = url.startsWith("#");
const isScheme = /^[a-zA-Z]+:/.test(url); // matches mailto:, tel:, etc.

if (isExternal || isAnchor || url.endsWith(".html") || isScheme) {
  return; // Let browser handle
}

      // ✅ Otherwise SPA route
      e.preventDefault();
      if ("navigation" in window) {
        navigation.navigate(url);
      } else {
        history.pushState({}, "", url);
        document.dispatchEvent(new PopStateEvent("popstate"));
      }
    });


	


	}



	toElCSS(){
		this.preffersId ? this.elCSS.unshift(this.res.id + " { \n") : (this.elCSS.unshift("." + this.class + " { \n"));
		this.elCSS.push(" } \n \n");
		// // console.warn("OI")
		return this.elCSS; 
	}

	getType(){ // 114145
		return "HTMLAnchorElement";
	}

	toCode(){
		if (this.excludeFromCodeTrue){
			return [""];
		}

		const cleanedObj = Object.fromEntries(
   		 Object.entries(this.options).filter(([key, value]) => value !== null)
		);

		const objString = toObjectSource(cleanedObj, 4);

        return [`new Link().set(${objString})`];
	}


	
	setup(){
		let el = document.createElement("a");
		el.setAttribute("href", this.link);
		el.style.textDecoration = "none";
		el.style.color = "black";
		el.style.fontFamily = "Arial";
		
		// An icon-only link has no text: not the word "undefined".
		var text = document.createTextNode(this.text == null ? "" : String(this.text));
		el.appendChild(text);
		
		this.res = el;

		if (this.stopEM === false){
			this.em(1);
		}
		
		return this;
	}

	appendImageAsChild(options, margin){


// // console.log(options);


		let link = document.createElement("a");
		options.options.vtn && (link.style.viewTransitionName = options.options.vtn);
		
		link.setAttribute("href", options.options.url);
		let img = document.createElement("img");

		if (options.options) {
			img.style.width = options.options.size;
			options.options.radius && (img.style.borderRadius = options.options.radius);
			img.setAttribute("src", options.options.img);
			// `pad` here is a raw CSS shorthand string, not the array-of-sides
			// spec `pad` means everywhere else. Left as it is: changing the
			// shape would break any caller passing a string.
			options.options.pad && (this.res.style.padding = options.options.pad);
			link.appendChild(img);
		}


		
		// Clears styles
		this.res = link; // 10:00:39
		

	if (margin){
		this.res.style.marginLeft = margin;
	}

	
	//	alert("K")
		return this;
	} // jquery wrap 9:41:49 18/04/23
	
	//@ icon {object}: An image beside the link text: {url, size: "20px", padding: "10px" (the gap between them), side: "end" (after the text) or "start" (before it, as a flag before a language name), alt: ""}. Decorative by default (empty alt, hidden from screen readers) because the link already has a name — its text, or `aria: {label}` for an icon-only link. Give `alt` only when the icon says something the name does not.
	addIcon(obj){
		let img = document.createElement("img");
		img.style.width = obj.size || "20px";
		img.style.height = "auto";
		img.style.display = "block";
		img.style.flexShrink = "0";
		const start = obj.side === "start";
		// No text beside it: no gap either.
		const gap = obj.padding != null ? obj.padding : ((this.res.textContent || "").trim() ? "10px" : "0");
		if (start) img.style.marginRight = gap; else img.style.marginLeft = gap;
		img.setAttribute("src", obj.url);
		const alt = typeof obj.alt === "string" ? obj.alt : "";
		img.setAttribute("alt", alt);
		if (!alt) img.setAttribute("aria-hidden", "true");
		// The link lays its text and icon out on one line.
		const d = this.res.style.display;
		this.res.style.display = d === "block" || d === "flex" ? "flex" : "inline-flex";
		this.res.style.alignItems = "center";
		if (start) this.res.insertBefore(img, this.res.firstChild); else this.res.appendChild(img);
		return this;
	}
	

	removeQuotesFromFirstWord(jsonString) {
		if (!jsonString){
			return;
		}
		const modifiedJSON = jsonString.replace(keyPattern(), "$1:");
		return modifiedJSON;
	  }



	set(obj){ // make it like I would like it

// push at all times
true && (this.elCSS.push(`text-decoration: none; \n`));
this.options = obj;

let stra = "";

//@ onTap {function}: A click handler, added with addEventListener("click"). It does not stop the browser following `url`; call `event.preventDefault()` in it for that.
obj.onTap && this.onTap(obj.onTap);


//@ tags {object}: `{open, close}`: names of window events that play the `animation` node's open and close keyframes, besides "sidebar:open" and "sidebar:closed". Only for an animation without `fireAt`.
obj.tags && super.setTags(obj.tags); // Has to be in both

//@ id {text}: The id attribute, written as given: a leading "#", as page specs write it ("#cta"), is kept. A design node's `target` matches it with or without the "#".
obj.id && this.res.setAttribute("id",  obj.id);
obj.id && super.setID(obj.id);

this.commonMethods(obj);

obj.flex && (this.res.style.display = "flex");


//@ fixMobileTap: Make the link dependable to tap on touch screens: touch-action: manipulation (no double-tap-zoom delay), pointer-events: auto, cursor: pointer, and position: relative with z-index 1 to lift it above a clipping parent. It does not change the tap highlight; for that use `WebkitTapHighlightColor`.
obj.fixMobileTap && this.fixMobileTap(obj.fixMobileTap);


let rempad = this.removeQuotesFromFirstWord(JSON.stringify(obj.pad));
obj.pad && (stra += `\n pad: ${rempad},`);

		//@ preffersId: In exported CSS, select this link by its id instead of its `class`.
		obj.preffersId && (this.preffersId = obj.preffersId);
		(obj.preffersId != undefined) && (stra += `\n preffersId: ${obj.preffersId},`);

		//@ class: The class name this link's rules are exported under. It is not set on the rendered element.
		obj.class && super.setClass(obj.class);
		obj.class && (stra += `\n class: ${jsString(obj.class)},`);
		//alert(obj.class);

		if (obj.borderObj){
			//alert(`${obj.borderObj.width}px solid ${obj.borderObj.color}`);
			this.res.style.border = `${obj.borderObj.width} solid ${obj.borderObj.color}`;
			this.res.style.borderRadius = `${obj.borderObj.radius}`;
			

			let rem = this.removeQuotesFromFirstWord(JSON.stringify(obj.borderObj));
			stra += `\n borderObj: ${rem},`;
		}

		if (this.options.preffersId === false) {
			this.html.push(`<a class="${obj.class}" href="#hello">${obj.text}</a> \n \n`);
		} else if (obj.id) {
			this.html.push(`<a id="${obj.id.substr(1)}" href="#hello">${obj.text}</a> \n \n`);
		}

		//@ blastData: Has no effect: it stores a colour that nothing reads. For outlined text use the `blast` node.
		if (obj.blastData != undefined) {
			let rem = this.removeQuotesFromFirstWord(JSON.stringify(obj.blastData));
			super.setAny({ globalBlast: `1px ${obj.blastData.color}` }); // pass this color
			obj.blastData && (stra += `\n blastData: ${rem},`);
		}

  //@ nowrap: Keep the label on one line (white-space: nowrap).
		obj.nowrap && (this.res.style.whiteSpace = "nowrap");
		obj.font && this.font(obj.font);
		obj.font && (stra += `\n font: ${jsString(obj.font)},`);
		obj.font && (this.elCSS.push(`font-family: "${obj.font}"; \n`));
		
	   //@ fluidc: The older name of `size`: fluid type-scale step "S1"…"S6".
	   obj.fluidc && this.fluidCopy(obj.fluidc);
		obj.fluidc && (stra += `\n fluidc: ${jsString(obj.fluidc)},`);

	//	obj.size && (stra += `\n size: "${obj.size}",`);


		//@ clampc: Font size from a clamp() table: "S1" 6rem, "S2" 5rem, "S3" 4.25rem, "S4" 3.5rem (each fixed), "S5" 2.75rem to 3.25rem with the viewport. "S6" sets nothing, because its value is not valid CSS. For a fluid size use `size`.
		obj.clampc && this.clampCopy(obj.clampc);


		this.options.id && (stra += `\n id: ${jsString(this.options.id)},`);


		//@ align: Text alignment of the label (CSS text-align), e.g. "center". A link is inline-block, as wide as its text, so this shows only with `width` or `block`.
		obj.align && this.leftAlign(obj.align); // 1145 WOW
		obj.align && (stra += `\n align: ${jsString(obj.align)},`);


		//@ type: Any truthy value renders the link as a block (display: block). Links built from a page spec carry `type: "a"`, so they are blocks; a `new Link()` is inline-block.
		obj.type && (this.res.style.display = "block");
		obj.color && this.color(obj.color);
		obj.color && (stra += `\n color: ${jsString(obj.color)},`);
		obj.color && (this.elCSS.push(`color: "${obj.color}"; \n`));

		obj.background && this.background(obj.background);
		let stro = this.removeQuotesFromFirstWord(JSON.stringify(obj.background))
		obj.background && (stra += `\n background: ${stro},`);

		obj.hover && this.hover(obj.hover); // 23:20:51 Wow!
		let stre = this.removeQuotesFromFirstWord(JSON.stringify(obj.hover))
		obj.hover && (stra += `\n hover: ${stre},`);


		
	

		obj.blast && (this.blastData = obj.blast);

		// Wasn't there !!!
		obj.bold && (stra += `\n bold: ${obj.bold},`);

  //@ block: Render as a block-level element rather than inline.
		obj.block && this.toBlock();
		obj.block && (stra += `\n block: ${obj.block},`);


		obj.radius && (stra += `\n radius: ${jsString(obj.radius)},`);

		obj.width && (stra += `\n width: ${jsString(obj.width)},`);

		

		obj.maxWidth && this.maxWidth(obj.maxWidth);
		// // // console.log(obj.arrayMargin);


		


		//@ url: The link target, written to href. A page spec writes it as `link`, which the Designer copies here.
		obj.url && this.res.setAttribute("href", obj.url);
		stra += `\n url: ${jsString(obj.url)},`;

		//@ text: The label, set as the link's text. Leave it out for an icon-only link and name the link with `aria: {label}`.
		obj.text && (this.res.textContent = obj.text);
		stra += `\n text: ${jsString(obj.text)},`;

		
		// stra += `\n text: "${obj.text}",`;


		//@ data {object}: Turns the link into an image link. `{options: {url, img, size, radius, vtn}}` builds an `<a href=url>` around an `<img src=img>` of width `size`, with a 20px left margin; `vtn` is its view-transition-name. It REPLACES the text link: the text and the styles set before it are lost. For an image beside the text use `icon`.
		if (obj.data){
		obj.data && this.appendImageAsChild(obj.data, "20px");
 
		let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.data));
		obj.data && (stra += `\n data: ${stringified}`);
		}

		if (obj.icon) {
			this.addIcon(obj.icon);
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.icon));
			(stra += `\n icon: ${stringified},`);
		}

		//@ shadow {node}: The `shadow` design node, `{op: {name: "shadow", steps, colors, movements, radius}, range?, target?}`: one drop-shadow per step on the label, within the node's width range. See Nodes › Shadow.
		if (obj.shadow){
			let noiseObject = obj.shadow;
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(noiseObject));
			 (stra += `\n shadow: ${stringified},`);
		}

		//@ stroke: Has no effect on Link: the Designer passes the blast node to a link as `blast`.
		if (obj.stroke) {
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.stroke));
			obj.stroke && (stra += `\n stroke: ${stringified},`);
		}

		//@ backgroundOp {node}: The `background` design node, as the Designer passes it: within the node's width range the link's background turns green; the node takes no colour. For a background colour use `background`.
		if (obj.backgroundOp) {
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.backgroundOp));
			stra += `\n backgroundOp: ${stringified},`;
		}

		//@ marginOp: Has no effect on Link.
		if (obj.marginOp) {
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.marginOp));
			stra += `\n marginOp: ${stringified},`;
		}

		//@ gradient {node}: The `gradient` design node, `{op: {name: "gradient", gradient: "linear-gradient(…)"}, range?, target?}`: fills the letters with the gradient (background-clip: text) within the node's width range. See Nodes › Gradient.
		if (obj.gradient) {
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.gradient));
			(stra += `\n gradient: ${stringified},`);
		}

		//@ animation {node}: The `animation` design node, `{op: {name: "animation", keyframesOpen, keyframesClose, openOptions, closeOptions, fireAt?}, range?, target?}`: plays the open and close keyframes on the "sidebar:open" and "sidebar:closed" window events (and those named in `tags`), or once when the page scrolls past `fireAt` ("300px"). Under prefers-reduced-motion it shows the end state instead. See Nodes › Animation.
		if (obj.animation) { // This does not fire for nasa link with id #swimoa
			// alert("PPP" + obj.id);
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.animation));
			(stra += `\n animation: ${stringified},`);
		}

		if (obj.transform) { // This does not fire for nasa link with id #swimoa
			// alert("PPP" + obj.id);
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.transform));
			(stra += `\n transform: ${stringified},`);
		}

		//@ blast {node}: The `blast` design node, `{op: {name: "blast", color, width}, range?, target?}`: outlines the letters (transparent fill, a text stroke of `width`, 1px by default) within the node's width range. See Nodes › Blast.
		if (obj.blast) { // This does not fire for nasa link with id #swimoa
			// alert("PPP" + obj.id);
			let stringified = this.removeQuotesFromFirstWord(JSON.stringify(obj.blast));
			(stra += `\n blast: ${stringified},`);
		}

		//obj.keySet && (stra += `\n keySet: ${stringified},`);

		let str = `new Link().set({${stra}}) \n`;

		this.code.push(str);
		obj.color && this.color(obj.color);


  //@ rounded: Apply the default corner radius (0.5rem). Use `radius` for a specific value.
		// It called the deprecated round() with no value, which set
		// border-radius to undefined: no rounding, and a deprecation error in
		// the console of every page that used it.
		obj.rounded && this.radius("0.5rem");

  //@ new: Open in a new tab — sets target="_blank" and rel="noopener noreferrer".
		if (obj.new){
			this.res.setAttribute("target", "_blank");
   			this.res.setAttribute("rel", "noopener noreferrer"); // security best practice
		}

  //@ download: Save the linked file instead of opening it. `true` keeps the file's own name; a string is the name to save it as (e.g. "petr-vabrousek-photos.zip"). Browsers honour it only for files on the same site.
		if (obj.download !== undefined && obj.download !== false && obj.download !== null){
			this.res.setAttribute("download", obj.download === true ? "" : String(obj.download));
		}

	//---


	
	//---

	
// 504-711 REACT ON TRANSFORM

// A string transform is plain CSS (commonMethods applied it); only a node animates.
(obj.transform && typeof obj.transform === "object") && this.reactOnTransform(obj.transform);


	


	let arr = [];
	// // console.log("....obj");

	// alert("O")

	// `border` is a design node here only when it IS one ({op: {name}}). A
	// CSS string ("1px solid #0B0B0C", applied by commonMethods) or a
	// {width, color} object used to land in this list and crash the whole
	// page on `.op.name`.
	const borderNode = obj.border && typeof obj.border === "object" && obj.border.op && typeof obj.border.op === "object" ? obj.border : undefined;
	let ft = [borderNode, obj.blast, obj.gradient, obj.animation, obj.span, obj.shadow, obj.backgroundOp, obj.animation, obj.transform]//obj.gradient.filter(el => el.op.name !== "layout");
		// // // console.log(ft);

		// // console.log("hawai");
		// // console.warn(ft);

		ft = ft.filter(el => el != undefined && typeof el === "object" && el.op && typeof el.op === "object");

	
if (ft.length > 0){


		if (obj.gradient){
				this.globalGradient = obj.gradient.op.gradient;
			
				if (obj.gradient?.op?.direction === "radial") {
					this.globalGradient = "radial-gradient(circle at center, orange, green)";
				}
			
			
			}

		
			if (obj.stroke){
				super.setAny({globalBlast: `${obj.stroke.op.width} ${obj.stroke.op.color}`});
			}


		// // console.log("LATA")
		// // console.log(ft);
		// // console.log(obj.shadow);

		for (var i = 0; i < ft.length; i++){
			// // // console.log("Hello");
			arr.push({
				range: ft[i].range,
				log: ft[i].op.name,
				target: ft[i].target,
				op: ft[i].op
			});
		}

		

		// THIS GETS OWERWRITTEN

		//alert(obj.hover && obj.hover.border);
		let keep = [];
		if (obj.borderObj /*|| (obj.hover && obj.hover.border)*/){
			keep.push("border");
		}

		if (obj.background){
			keep.push("background");
		}

		if (obj.mar){
			keep.push("margin");
		}
		
		if (obj.animation){
			// alert("PP")
			keep.push("animation");
			
		}

 // alert(obj.id);
// obj.id is undefined why ???

		// it isn't in ID

		// // console.log("Keeper");
		// // console.log(keep); // add animation code
	

	
// animation: "[]"
		//@ isNavA: Has no effect.
		//@ span {node}: The `span` design node, for styling parts of a text. It does not work on Link: each part becomes a nested `<a>` with no href. Use it on Text.
		this.chainReact(arr, obj.id, keep, obj.isNavA); // pass el name in argument ???
		this.res.style.zIndex = 1;
	}


	


		// 211518 you know howf
	
	//---

		return this;
	}

	fixMobileTap(obj){
		 this.res.style.pointerEvents = "auto";     // allow clicks/taps
  		 this.res.style.touchAction = "manipulation"; // prevent Safari gesture quirks
  		 this.res.style.cursor = "pointer";         // good for desktop UX
  		 this.res.style.zIndex = "1";               // bring above clipping parent
  		 this.res.style.position = "relative";      // create stacking context
	}



	maxWidth(mw){
		this.res.style.maxWidth = mw;  // 121339 in flex
		return this; // 121550 pbends
	}



	leftAlign(alg){
		this.res.style.textAlign = alg;
		return this;
	}
	
// 22:27:47 //22155 snap to change phone screen
 


	getClampValue(name){
		if (name === "S6"){
			return "clamp(2.25rem, 2vw+1.5rem, 3.25rem)";
		} 

		if (name === "S5"){
			return "clamp(2.75rem, 2vw + 1.5rem, 3.25rem)";
		} 

		if (name === "S4"){
			return "clamp(3.5rem, 2vw + 1.5rem, 3.25rem)";
		} 

		if (name === "S3"){
			return "clamp(4.25rem, 2vw + 1.5rem, 3.25rem)";
		} 

		if (name === "S2"){
			return "clamp(5rem, 2vw + 1.5rem, 3.25rem)";
		} 

		if (name === "S1"){
			return "clamp(6rem, 2vw + 1.5rem, 3.25rem)";
		} 
	}

	clampCopy(name){
		this.res.style.fontSize = this.getClampValue(name)
		return this;
	}

	fluidCopy(name){
        
        const display1 = "calc(1.625rem + 5.075vw)";
        
        if (name === "S1"){
		
             this.res.style.fontSize = display1;
        }
         
        const display2 = "calc(1.500rem + 4.3vw)";
        
        if (name === "S2"){
			
             this.res.style.fontSize = display2;
        }
        
        
        const display3 = "calc(1.375rem + 3.525vw)";
        
        if (name === "S3"){
			
             this.res.style.fontSize = display3;
        }

		const display4 = "calc(1.250rem + 2.75vw)";
        
        if (name === "S4"){
			
             this.res.style.fontSize = display4;
        }

		const display5 = "calc(1.125rem + 1.975vw)";
        
        if (name === "S5"){
			
            this.res.style.fontSize = display5;
        }


		const display6 = "calc(1rem + 0.5vw)"; // calc(1rem + 1.2vw)
        
        if (name === "S6"){
             this.res.style.fontSize = display6;
        }
        
              return this;
    }


	inlineBlock(){
		this.res.style.display = "inline-block";
		return this;
	}
    

	toBlock(){
		this.res.style.display = "block";
		return this;
	}


	
	
	
	color(c){
		this.res.style.color = c;
		return this;
	}
	


	newWindow() {
		this.res.target = "_new";
		return this;
	}
    
	/**
	 * Corner radius. A number is pixels; a string is passed through, so
	 * `radius("50%")` and `radius(12)` both work.
	 */




 // 220812 la olympics 2028


	
	
	transition(duration){
		this.res.style.transition = `${duration}s ease-in-out`; // stop resize ???
		this.res.style.transionProperty = `background, color`;
		return this;
	}



	italic(){
		this.res.style.fontStyle = "italic";
		return this;
	}
	
	
    
    medium() {
		const adj = () => {
			let query = window.matchMedia("(max-device-width: 415px)");

			if (query.matches) {
				this.res.style.fontSize = '2rem';
			} else {
				this.res.style.fontSize = '1.5em';
			}
		}

		adj();
		this._on(window, "resize", adj);
		return this;
	}
	
    opacity(o){
        this.res.style.opacity = o;
        return this;
    }
    

	/**/
	
    
   
    
    
    
    
	
	em(n){
		let query = window.matchMedia("(max-device-width: 415px)");	
		
		const res = () => {
			if (query.matches) {
				this.res.style.fontSize = `2em`;
			} else {
				this.res.style.fontSize = `1em`;
				//alert("ONE 1 EMA!")
			}
		}
		
		
	
		
		
	
		res();
		
	
		
		this._on(window, "resize", res);
		
		
		
		return this;
	}
	
	
	font(family){
		this.res.style.fontFamily = family;
		return this;
	} 
	
	
	render(div){

		

		if (div){
			document.querySelector(div).appendChild(this.res);
		} else {
			return this.res;
		}
	
		return this;
	}
}

export { Link };
