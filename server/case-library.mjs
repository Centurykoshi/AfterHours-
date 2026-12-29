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
 'R7 identifies Rafi. The missing reels and circular prints identify the shipment.','The reels turn up in a locker. Rafi had tried to hide the only surviving footage of the quay before the flood.')]},
{title:'The Thirteenth Ticket',category:'Heist',hook:'Twelve dinners went up to the penthouse. Thirteen came back. One hid a stolen diamond.',cast:['Nila','Oren','Bea'],roles:['Counter detective','Lift inspector'],acts:[
chapter('An extra mouth','The hotel diamond disappears during supper. One of thirteen returned meal lids has a gem-sized dent.',[
 ['Which meal was a decoy?','Pie','Soup','Pie','Toast'],['Where was it added?','Pantry','Diner','Suite','Pantry']],
 ['The diner sent six soups, four pies and two toasts.','The suite returned six soups, four pies and two toasts.','The lift has one intermediate stop, the pantry.','At the bottom a porter counted six soups, five pies and two toasts.','The extra lid still carries a flake of diamond setting.','The bottom camera shows the porter never touched the trays.'],
 'Only the pie count rose between the suite and the porter. The pantry was the only stop.','A strip of receipt paper is wedged in the dent. The ink has run, except for a time.'),
chapter('Borrowed minutes','The extra pie was rung through the pantry till. A runner swears the lift had already passed.',[
 ['When was the sale in real time?','00:09','00:05','00:09','00:13'],['Which lift took it?','Blue','Red','Gold','Blue']],
 ['The till printed 00:13 for the extra pie.','At midnight the till read 00:04.','Nobody adjusted the till during the shift.','The blue lift stopped at the pantry from 00:08 to 00:10.','Red left at 00:06. Gold arrived at 00:12.','The pie went into the open lift the instant the receipt printed.'],
 'Subtract the four fast minutes. Only Blue was open at 00:09.','The blue lift has no buttons inside. A punched card summoned it.'),
chapter('The missing corner','Each worker carried a single card. The lift scanner saved two features before it jammed.',[
 ['Whose card opened Blue?','Bea','Oren','Bea','Nila'],['Which detail rules out Nila?','Edge','Edge','Colour','Hole']],
 ['The scanner saw a round hole.','Nila and Bea carry round punches.','Oren carries a star punch.','Both bottom corners passed the scanner intact.','Nila alone has a clipped bottom edge.','All three cards are green.'],
 'The round hole excludes Oren. The intact edge excludes Nila.','Bea admits lending the card. She slipped a spoonful of violet jam under the handle first.'),
chapter('Violet fingers','The pantry camera shows a single gloved hand using the card and hiding the stone in a numbered tin.',[
 ['Who used the card?','Oren','Nila','Bea','Oren'],['Which tin holds the stone?','Tin 6','Tin 6','Tin 4','Tin 8']],
 ['Only the thief touched the wet jam after Bea set the trap.','Oren wore linen. Nila wore leather. Bea wore rubber.','The thief used the middle tin on the shelf.','A linen thread is trapped in the jam beneath the handle.','The shelf reads 8, 6, 4 from left to right.','Each worker kept the same gloves on all evening.'],
 'The thread identifies Oren. The middle tin is six.','Under a layer of candied violets lies the diamond. Bea frames the thirteenth ticket above the till.')]},
{title:'A Face in the Margins',category:'Blackmail',hook:'A newspaper prints a confession in tomorrow’s edition. The woman who signed it is sitting beside you.',cast:['Uma','Sol','Kit'],roles:['Copy editor','Print examiner'],acts:[
chapter('The impossible byline','Uma denies signing the confession. Compare the page with her old letters before the morning run.',[
 ['Where did the signature come from?','Rent letter','Birthday card','Rent letter','Petition'],['How was it transferred?','Stamp','Pen','Stencil','Stamp']],
 ['The signature includes a tiny crescent from a coffee ring.','Only the rent letter has a coffee ring.','The birthday card and petition are spotless.','Ink forms a raised border around the entire imprint.','A rubber stamp leaves raised edges. A stencil leaves gaps.','The line has no gaps and no pressure groove from a pen.'],
 'The crescent ties the signature to the rent letter. Raised edges identify the stamp.','The editor pulls the page. A second copy slides under the door with a demand for cash.'),
chapter('Mirror type','The demand includes a line of type accidentally printed backwards. It gives a drop location and a box number.',[
 ['Which location?','Pier','Park','Pier','Mill'],['Which box?','Box 12','Box 21','Box 7','Box 12']],
 ['The backwards line reads 21 REIP.','Every character position was reversed, including digits.','The mill has no lockers.','Box 21 is welded shut.','A receipt for box 12 carries fresh printing ink.','Box 7 was removed last winter.'],
 'Read the whole string backwards to obtain PIER 12.','There is no money in the box. A carbon sheet shows the blackmailer booked a private print run.'),
chapter('Two presses','Someone slipped the demand into one of three jobs. Identify the press and the job from its mechanical faults.',[
 ['Which press?','West','East','West','Hand'],['Which job?','Menus','Posters','Labels','Menus']],
 ['Every fifth line on the demand dips.','West slips every fifth line. East slips every sixth.','The hand press has no feed rollers and leaves straight lines.','The back of the demand bears a wet offset of a price list.','Only the menus included prices.','The posters and labels were already dry when the demand was printed.'],
 'The five-line pattern matches West. The wet price list puts it in the menu run.','A torn apron pocket hangs from the feed lever. A brass locker key is still inside.'),
chapter('Last edition','The key opens the operator’s personal locker. Inside is a ledger and an envelope addressed to Uma.',[
 ['Who sent the demand?','Kit','Kit','Sol','Uma'],['What was the real target?','Ledger','Cash','Stamp','Ledger']],
 ['The key has two teeth and a blue enamel head.','Sol and Kit have blue keys. Uma has a red key.','Sol alone has three teeth. The others have two.','The envelope says to leave the cash and bring the original book of debts.','The ledger lists every debt Kit erased from the public accounts.','The stamp was thrown away before the demand was sent.'],
 'Blue and two teeth identify Kit. The private instructions demand the ledger.','Uma prints the missing accounts where the confession would have been. By breakfast every debtor has a copy.')]}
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
