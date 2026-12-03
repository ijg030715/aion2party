import {buildFormation} from './engine.js';
self.onmessage=({data})=>{try{self.postMessage({result:buildFormation(data)});}catch(e){self.postMessage({error:e.message});}};
