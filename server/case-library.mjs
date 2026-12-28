// Shared with the offline rules bundle. Only the public catalogue reaches online players.
function chapter(name,scene,questions,clues,proof,reveal){
 const fields=[],answers=[],options=[]
 for(const [question,answer,...choices] of questions){
  fields.push(question);answers.push([answer]);options.push(choices)
  if(!choices.includes(answer))throw Error('Missing case option')
 }
 return {name,scene,fields,answers,options,clues:[clues.slice(0,3),clues.slice(3)],proof,reveal,
 rules:'Choose one answer per question. '+fields.join(' '),fun:'Find a second source that rules out the most convincing alternative.',
 hints:['Compare two independent observations.','Look for a detail the misleading account cannot explain.','Test the alternative against every recorded observation.']}
}
const newStories=[
{title:'The Blue Underneath',category:'Forgery',hook:'A dead painter has signed a portrait of a bridge that opened last week.',cast:['Ira','Dev','Sana'],roles:['Paper analyst','Gallery investigator'],acts:[
chapter('A bridge too far','The gallery swears the entire portrait dates from 1964. The frame still smells of oranges.',[
 ['What was changed?','Background','Frame','Signature','Background'],['Which feature proves it?','Cable tower','Cable tower','Gold leaf','Initials']],
 ['The 1964 catalogue shows the same girl against an empty sky.','The signature sits under intact original varnish.','The bridge tower has a distinctive split crown.','An invoice dates the original gold frame to 1963.','The split crown was designed last year.','Only the skyline has a second layer of paint.'],
 'The tower postdates the painting. The initials and frame match the original.','An ultraviolet lamp reveals a second skyline. Under it is a little blue boat.'),
chapter('Two kinds of blue','Three workshops sent samples. Which one mixed the new sky?',[
 ['Which workshop?','Pier','Hill','Pier','Court'],['Which binder?','Wax','Oil','Gum','Wax']],
 ['The top layer softens with gentle warmth.','Oil and gum stayed firm in the comparison test.','Pier uses wax mixed with crushed white shell.','The top layer contains shell fragments.','Hill works only in oils.','Court binds its blue with gum.'],
 'Only Pier uses the heat-sensitive wax and shell mixture.','Pier kept a carbon copy of the commission. The name is missing, but a seal survived.'),
chapter('The backwards bird','A crescent stamp on the order points left. In the carbon copy a bird seems to fly backwards.',[
 ['Who stamped the order?','Sana','Ira','Sana','Dev'],['Which seal was used?','Right crescent','Left crescent','Circle','Right crescent']],
 ['A seal reverses its design when pressed.','Dev owns a round seal.','Ira keeps a left-facing crescent.','Sana carries a right-facing crescent.','The original paper has the same left-facing impression.','A bird printed on the carbon sheet is visible through its back.'],
 'The impression reverses the right-facing seal. Only Sana has that seal.','Sana says the gallery asked her to hide the boat before the sale.'),
chapter('The owner of the boat','The boat has a number on its sail. A folded donation agreement is tucked behind the lining.',[
 ['Who owns the work?','Boat trust','Gallery','Boat trust','Sana'],['What was the motive?','Illegal sale','Repair damage','Family gift','Illegal sale']],
 ['The recovered sail reads BT-8.','The trust identifies its eight loans by sail number.','The gallery may exhibit loans but cannot sell them.','The auction sheet lists this portrait as gallery property.','The sail is undamaged under the wax.','Sana was paid to hide all ownership marks.'],
 'BT-8 identifies a loan. Hiding it allowed a sale the gallery could not legally make.','The auction stops. When the wax is lifted, eight retired ferry hands recognise their first boat.')]},
{title:'The Empty Raincoat',category:'Missing person',hook:'A lighthouse keeper disappears. His coat takes the last ferry without him.',cast:['Noor','Pavel','Kit'],roles:['Search lead','Harbour liaison'],acts:[
chapter('An empty sleeve','The ferry camera shows a yellow coat boarding. Keeper Eli has not answered his phone.',[
 ['What carried the coat?','Trolley','Passenger','Trolley','Dog'],['Did Eli board?','No','Yes','No']],
 ['The coat travels at the height of the luggage rail.','Two narrow wheel tracks run under its hem.','The ferry carried one laundry trolley.','No animals were aboard.','The crew checked every passenger against a photo of Eli. No match.','The laundry receipt includes a yellow raincoat.'],
 'The tracks and laundry receipt explain the coat. The crew ruled out Eli.','A hearing aid on the pier picks up a faint repeating knock.'),
chapter('Through the wall','The knocks carry through a pipe. Three shelters sit along the shore.',[
 ['Where is Eli?','Pump room','Boathouse','Pump room','Ice store'],['Which link carried the knock?','Copper','Rope','Air duct','Copper']],
 ['A contact microphone on copper records each knock.','The boathouse has only a rope bell.','The ice store duct ends at a sealed vent.','Only the pump room connects to the pier by copper pipe.','The microphone goes quiet when lifted off the pipe.','The tide covers the pump room steps.'],
 'The only continuous path to the pier runs from the pump room.','A waterproof camera shows Eli on a bench with a small bundled shape.'),
chapter('The second heartbeat','A rescuer thinks Eli took a child into the flood. The camera has a second angle.',[
 ['Who is with Eli?','Seal pup','Child','Dog','Seal pup'],['Why did he enter?','Rescue','Repair','Rescue','Shelter']],
 ['The bundle has flippers and pale whiskers.','The aquarium lost a young seal in the surge.','Eli signed out a marine rescue sling.','His toolkit is still locked away.','The camera shows him following the animal inside.','There are no missing children in the harbour register.'],
 'The flippers identify the pup. Eli followed it carrying rescue equipment.','The exit door is pinned by the tide. Eli points upward.'),
chapter('A square of sky','The harbour crew has one opening before the next wave. Pick a dry access point and the right team.',[
 ['Which entrance?','Roof hatch','Sea door','Roof hatch','Drain'],['Which crew?','Tower team','Ferry team','Tower team','Dive team']],
 ['The sea door is below the flood line.','The drain narrows to ten centimetres.','The hatch opens above the highest tide.','Only the tower team has the roof key.','The ferry team cannot reach the roof from its deck.','The dive team is stationed across the bay.'],
 'The roof hatch is dry and only the tower team has the key.','Eli climbs out with the pup. The ferry returns with his freshly pressed raincoat.')]},
{title:'Six Seconds of Static',category:'Codes & signals',hook:'A silent station sends a distress call in the spaces between weather reports.',cast:['Uma','Rafi','Jin'],roles:['Signal reader','Dispatch lead'],acts:[
chapter('Dead frequency','The transmitter log has one phrase in block letters. Work out which words matter.',[
 ['Which destination?','Pier','Pier','Mill','Fort'],['What was the key?','Initials','Lengths','Initials','Endings']],
 ['The original message reads PALE ICE EATS ROPES.','A pencilled instruction says to read the head of each word.','The station uses four-letter destinations.','The last letters read EE SS.','The paper has four small dots above the first letters.','The harbour directory lists Pier, Mill and Fort.'],
 'The initials P I E R spell the destination.','A box beneath the pier holds a receiver tuned to three short bursts.'),
chapter('The false echo','There are two copies of each burst. The weaker one always follows by exactly six seconds.',[
 ['How many senders?','One','Two','Three','One'],['What repeats the signal?','Relay','Relay','Buoy','Second ship']],
 ['The relay repeats every input after six seconds.','The duplicate has the identical accidental cough.','Disconnecting the relay removes only the quieter copy.','The buoy transmits light alone.','No second carrier frequency appears.','One microphone serial number is embedded in both copies.'],
 'The repeated cough and disconnect test identify a single relayed recording.','Removing the duplicate leaves three clean numbers on the tape.'),
chapter('The berth cipher','The tape says 3, 1, 2. Three dock symbols appear on the dispatch board.',[
 ['What word is encoded?','CAB','BAC','CAB','ABC'],['Which dock symbol?','Taxi','Anchor','Bell','Taxi']],
 ['The codebook assigns A to 1, B to 2 and C to 3.','The operator underlined the instruction to read left to right.','Taxi marks the old cab landing.','The anchor marks the cargo quay.','The bell marks the chapel steps.','The station uses everyday words for dock signs.'],
 '3, 1, 2 gives CAB, the taxi landing.','A locked taxi contains a tape deck, a wet jacket and an unsigned dispatch card.'),
chapter('The voice in the cab','A dispatcher sent the recording to divert the patrol. Find the operator and the hidden cargo.',[
 ['Who made the recording?','Rafi','Uma','Rafi','Jin'],['What went missing?','Film cans','Film cans','Cash','Medicine']],
 ['The tape carries microphone serial R7.','Rafi signed out R7. Uma had U2 and Jin had J4.','The cash seals were intact.','The pharmacy counted every crate.','The cinema shipment arrived six reels short.','Metal circles in the taxi dust match the empty film rack.'],
 'R7 identifies Rafi. The missing reels and circular prints identify the shipment.','The reels turn up in a locker. Rafi had tried to hide the only surviving footage of the quay before the flood.')]}
]
const categories=['Heist & logic','Heist & logic','Heist & logic','Object ordering','Chronological','Object ordering','Chronological','Chronological','Chronological','Murder mystery']
function caseMenu(catalog){
 return {type:'menu',cases:catalog.map(({title,hook,category},id)=>({id,title,hook,category:category||categories[id],...(id===9?{mode:'murder',featured:true}:{})}))}
}
const progressFields=['index','solved','points','hints','ready','notes','found','foundMeta','boards','field','fieldRev','interviews','noteReceipts','caseMode','storyState']
function changeCase(r,id,murderInitial){
 r.originalCase??=r.id
 const saved=r.savedCases??={}
 const next=saved[id]
 saved[r.id]={}
 for(const k of progressFields){
  if(Object.hasOwn(r,k))saved[r.id][k]=r[k]
  delete r[k]
 }
 delete saved[id]
 Object.assign(r,next||{index:0,solved:false,points:0,hints:0,ready:[false,false],notes:[],...(id===9?{caseMode:'murder-v1',storyState:murderInitial()}:{})})
 r.id=id
 r.caseEpoch=(r.caseEpoch||0)+1
}
export {newStories,caseMenu,changeCase,progressFields}
