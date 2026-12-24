type Pair = readonly [string, string]
/** title, first hint (a question), second hint (the clue that matters), why (after the round). */
interface Lesson {
  readonly title: Pair
  readonly ask: Pair
  readonly clue: Pair
  readonly why: Pair
}
const L = (title: Pair, ask: Pair, clue: Pair, why: Pair): Lesson => ({ title, ask, clue, why })

export const LESSONS = {
  G01: L(
    ['Gate memories', 'Gate ki yaadein'],
    ['Which old number is still inside each window?', 'Har window ke andar kaunsa purana number abhi bhi hai?'],
    [
      'A big number rules every window until it slides out of the last one.',
      'Bada number har window par raaj karta hai, jab tak wo bahar na nikal jaaye.',
    ],
    [
      'Each spirit remembers a different stretch of the trail. Small tiles push the big one out of the short memories first. This is called a sliding-window maximum.',
      'Har spirit line ka alag hissa yaad rakhti hai. Chhoti tiles bade number ko pehle chhoti window se bahar karti hain. Ise sliding-window maximum kehte hain.',
    ],
  ),
  G02: L(
    ['Sorted footsteps', 'Sorted kadam'],
    ['After sorting the numbers, which one sits in the middle?', 'Numbers sort karne ke baad beech mein kaun aata hai?'],
    ['Two equal values can push a third one out of the middle.', 'Do barabar numbers teesre ko beech se hata sakte hain.'],
    [
      'The largest and the last value are easy to see. The middle only appears after sorting, and equal values decide who stands there.',
      'Sabse bada aur aakhri number saaf dikhte hain. Beech wala sort karne par hi dikhta hai, aur barabar numbers tay karte hain wahan kaun hoga.',
    ],
  ),
  G03: L(
    ['Shape echoes', 'Shapes ki goonj'],
    ['Is this shape new, or has it already been counted?', 'Ye shape naya hai, ya pehle hi gina ja chuka hai?'],
    [
      'Repeating a shape grows a run but adds nothing to the different-shape count.',
      'Shape dohraane se line lambi hoti hai, par alag shapes ki ginti nahi badhti.',
    ],
    [
      'A run counts neighbours. A distinct count ignores repeats. One tile can change one and leave the other alone.',
      'Run padosiyon ko ginta hai. Alag shapes ki ginti repeat ko ignore karti hai. Ek tile ek ko badal sakti hai aur doosre ko nahi.',
    ],
  ),
  G04: L(
    ['Remainder rails', 'Remainder ki patri'],
    ['What is left after taking away as many sixes as you can?', 'Jitne ho sakein utne 6 hatane ke baad kya bachta hai?'],
    ['Zero is a real gate. A total of 6 or 12 lands there.', '0 bhi ek gate hai. Total 6 ya 12 ho to wahin jaata hai.'],
    [
      'The remainder wraps around after every six, so a bigger total can still mean a smaller gate.',
      'Remainder har 6 ke baad wapas ghoomta hai, isliye bada total bhi chhote gate par ja sakta hai.',
    ],
  ),
  G05: L(
    ['Low tide', 'Bhaata'],
    ['Which small number is about to leave the window?', 'Kaunsa chhota number window se nikalne wala hai?'],
    ['After the smallest leaves, the second smallest takes over.', 'Sabse chhota nikalte hi doosra sabse chhota aa jaata hai.'],
    [
      'A minimum lasts only as long as it stays in view. The runner-up was waiting all along.',
      'Minimum tabhi tak rehta hai jab tak window mein hai. Doosra number pehle se intezaar kar raha tha.',
    ],
  ),
  G06: L(
    ['Conditional tracks', 'Shart wali patri'],
    ['Is your last tile even or odd?', 'Tumhari aakhri tile even hai ya odd?'],
    [
      'Choose the last tile for the rule it switches on, not only for its value.',
      'Aakhri tile uske rule ke liye chuno, sirf value ke liye nahi.',
    ],
    [
      'The rule is decided after the whole trail is placed. The final tile does two jobs, value and switch.',
      'Rule poori line lagne ke baad tay hota hai. Aakhri tile do kaam karti hai, value aur switch.',
    ],
  ),
  G07: L(
    ['Queue ferry', 'Queue ferry'],
    ['Who is at the front of the ferry right now?', 'Abhi ferry mein sabse aage kaun hai?'],
    [
      'Anyone who must arrive later should board. Anyone needed now can walk.',
      'Jise baad mein pahunchna hai use chadhao. Jo abhi chahiye wo chal sakta hai.',
    ],
    [
      'A queue never lets anyone overtake inside it. The only way to change the order is to go around it.',
      'Queue ke andar koi overtake nahi karta. Order badalne ka ek hi tareeka hai, queue ke baahar se jaana.',
    ],
  ),
  G08: L(
    ['Stack cliffs', 'Stack ki chattaan'],
    ['What is covering the token you need?', 'Jo token chahiye uske upar kya rakha hai?'],
    ['Put things down in the opposite order to how you need them.', 'Jis order mein chahiye, uske ulte order mein rakho.'],
    [
      'A stack reverses whatever waits in it. Taking something out early saves it from being buried.',
      'Stack apne andar ka order ulta kar deta hai. Jaldi nikaalne se token dabta nahi.',
    ],
  ),
  G09: L(
    ['Twin scouts', 'Judwa scouts'],
    ['Is the current value too big or too small?', 'Abhi ki value badi hai ya chhoti?'],
    ['Each step should rule out a whole number, not just one pair.', 'Har step ek poore number ko bahar kare, sirf ek jodi ko nahi.'],
    [
      'Because the row is sorted, every step tells you one number that can never work again. That is why two scouts are enough.',
      'Line sorted hai, isliye har step batata hai ki ek number ab kabhi kaam nahi aayega. Isiliye do scouts kaafi hain.',
    ],
  ),
  G10: L(
    ['Pass of echoes', 'Goonj ka darra'],
    ['Which rule changes first when you add one tile?', 'Ek tile jodne par sabse pehle kaunsa rule badalta hai?'],
    [
      'In the pile, an equal tile removes its twin and shows what was below.',
      'Dher mein same tile apne judwa ko hata deti hai aur neeche wala dikhta hai.',
    ],
    [
      'Three memories run side by side. One forgets by age, one by size and one by matching pairs.',
      'Teen yaadein saath chalti hain. Ek umar se bhoolti hai, ek size se, aur ek jodi milne par.',
    ],
  ),

  N01: L(
    ['Balance bridge', 'Balance ka pul'],
    ['How much is still missing on the right?', 'Right par abhi kitna kam hai?'],
    ['Subtract what is already on the pan before choosing.', 'Chunne se pehle palde par rakha hua wazan ghatao.'],
    [
      'Several sets can make the same total. What matters is the missing amount, not the first number you see.',
      'Kai set same total de sakte hain. Zaroori hai kami, pehla dikhne wala number nahi.',
    ],
  ),
  N02: L(
    ['Odd footsteps', 'Odd kadam'],
    ['How many times will each lamp be flipped in all?', 'Har lamp kul kitni baar palta jaayega?'],
    [
      'Pressing the same switch twice does nothing. Order does not matter.',
      'Ek switch do baar dabane se kuch nahi hota. Order se farak nahi padta.',
    ],
    [
      'Only odd or even counts matter. So each switch is a yes or no choice, never more.',
      'Sirf odd ya even maayne rakhta hai. Isliye har switch bas haan ya nahi hai.',
    ],
  ),
  N03: L(
    ['Clock garden', 'Ghadi ka bageecha'],
    ['Is it shorter to go past zero?', 'Kya 0 ke paar jaana chhota padega?'],
    ['Count both ways around the dial before moving.', 'Chalne se pehle dono taraf se gino.'],
    [
      'On a dial, going back 1 is the same as going forward almost all the way. Wrapping through zero saves moves.',
      'Dial par 1 peeche jaana, lagbhag poora aage jaane jaisa hai. 0 ke paar jaane se chaalein bachti hain.',
    ],
  ),
  N04: L(
    ['Missing share', 'Kho gaya hissa'],
    ['Can you cut every part into the same size?', 'Kya sab tukdon ko same size mein kaat sakte ho?'],
    ['Turn every fraction into twelfths or twenty-fourths first.', 'Pehle har fraction ko 12 ya 24 ke hisson mein badlo.'],
    [
      'Fractions add up easily once they share a denominator. Different names can be the same amount.',
      'Denominator same ho to jodna aasaan hai. Alag naam wale fractions barabar ho sakte hain.',
    ],
  ),
  N05: L(
    ['Factor forge', 'Factor ki bhatti'],
    ['Which gear can touch the last one?', 'Aakhri gear se kaun jud sakta hai?'],
    ['Start from the end with fewer choices.', 'Us sire se shuru karo jahan options kam hain.'],
    [
      'Two numbers mesh through a shared divisor. The gear with the fewest partners decides the chain.',
      'Do numbers common divisor se judte hain. Jiske partner sabse kam hain, wahi chain tay karta hai.',
    ],
  ),
  N06: L(
    ['Budget boat', 'Budget ki naav'],
    ['How much space is wasted by your choice?', 'Tumhare chunaav se kitni jagah bekaar jaati hai?'],
    [
      'The best value per weight can leave a gap nothing fits into.',
      'Sabse achha rate wala item aisi jagah chhod sakta hai jisme kuch na aaye.',
    ],
    [
      'A great ratio is not enough. The whole load has to use the capacity well.',
      'Sirf achha rate kaafi nahi. Poora load capacity ko achhe se bhare, tab baat banti hai.',
    ],
  ),
  N07: L(
    ['Digit loom', 'Digits ka karkha'],
    ['Which rule cuts down the choices most?', 'Kaunsa rule sabse zyada options hataata hai?'],
    ['Fix the last digit first when you need divisibility.', 'Divisibility chahiye to pehle aakhri digit tay karo.'],
    [
      'Each rule removes numbers. Starting with the strictest one leaves very little to try.',
      'Har rule kuch numbers hataata hai. Sabse sakht rule se shuru karo to bahut kam bachta hai.',
    ],
  ),
  N08: L(
    ['Remainder wells', 'Remainder ke kuen'],
    ['Which levels satisfy the biggest divisor?', 'Sabse bade divisor ko kaunse level maante hain?'],
    [
      'List levels for one clue, then test the other clue on that short list.',
      'Ek clue ke levels likho, phir doosra clue usi chhoti list par check karo.',
    ],
    [
      'Each clue allows a repeating pattern of levels. The answer is where the patterns meet.',
      'Har clue levels ka ek repeat pattern deta hai. Jawaab wahan hai jahan patterns milte hain.',
    ],
  ),
  N09: L(
    ['Fair exchange', 'Barabar len-den'],
    ['Who can be settled completely in a single transfer?', 'Kaun ek hi transfer mein poora settle ho sakta hai?'],
    [
      'Look for a small group whose extra and shortage cancel exactly.',
      'Aisa chhota group dhoondho jiska extra aur kami bilkul cancel ho.',
    ],
    [
      'Every group that balances on its own saves one transfer. Good pairing beats fast paying.',
      'Jo group apne aap balance hota hai, wo ek transfer bachata hai. Sahi jodi jaldi dene se behtar hai.',
    ],
  ),
  N10: L(
    ['Market eclipse', 'Baazaar ka grahan'],
    ['How many separate trading days do you really need?', 'Sach mein kitne alag dinon par sauda karna zaroori hai?'],
    ['A slightly worse price can be better than paying another fee.', 'Thoda kharaab daam ek aur fee dene se behtar ho sakta hai.'],
    [
      'The fee is paid per day, not per item. Fewer trading days can beat better prices.',
      'Fee din ki lagti hai, item ki nahi. Kam din ka sauda achhe daam se jeet sakta hai.',
    ],
  ),

  P01: L(
    ['Turning leaves', 'Ghoomte patte'],
    ['How many quarter turns are left for each leaf?', 'Har patte ke kitne chauthai turn baaki hain?'],
    [
      'Four turns bring a leaf back. Linked leaves turn together.',
      'Chaar turn mein patta wapas aa jaata hai. Jude hue patte saath ghoomte hain.',
    ],
    [
      'Rotation goes in steps of four and never flips a shape. A linked leaf needs its partner counted too.',
      'Rotation chaar steps ka hota hai aur shape ko kabhi flip nahi karta. Jude patte ka hisaab bhi rakhna padta hai.',
    ],
  ),
  P02: L(
    ['Mirror lake', 'Mirror jheel'],
    ['How far is each cell from the mirror line?', 'Har cell mirror line se kitni door hai?'],
    ['The reflection sits at the same distance on the other side.', 'Reflection doosri taraf utni hi doori par hota hai.'],
    [
      'A reflection reverses the order of cells. Sliding a copy across keeps the order, and that is the trap.',
      'Reflection cells ka order ulta karta hai. Copy ko khiskane se order same rehta hai, aur wahi trap hai.',
    ],
  ),
  P03: L(
    ['Color weave', 'Rangon ki bunaai'],
    ['When does the shape repeat, and when does the colour repeat?', 'Shape kab repeat hota hai, aur rang kab?'],
    ['Track shape and colour separately.', 'Shape aur rang ko alag-alag track karo.'],
    [
      'Two cycles of different length drift apart. Together they only repeat after both have finished.',
      'Alag lambai ke do cycles ek doosre se khisakte hain. Dono poore hone par hi saath repeat hote hain.',
    ],
  ),
  P04: L(
    ['Folded path', 'Muda hua raasta'],
    ['How many layers are under the punch?', 'Chhed ke neeche kitni parat hain?'],
    ['Undo the last fold first. Every crease works like a mirror.', 'Aakhri mod pehle kholo. Har crease mirror ki tarah kaam karta hai.'],
    [
      'Each unfold doubles the holes and reflects them over the crease.',
      'Har baar kholne par chhed double hote hain aur crease ke paar reflect hote hain.',
    ],
  ),
  P05: L(
    ['Switch bloom', 'Switch wale phool'],
    ['Which taps can change this corner?', 'Is kone ko kaunse tap badal sakte hain?'],
    ['Corners have the fewest neighbours, so settle them first.', 'Konon ke padosi sabse kam hain, unhe pehle theek karo.'],
    [
      'Every tap is used once or never. Corners limit the choices for everything else.',
      'Har tap ek baar ya kabhi nahi. Kone baaki sab ke options kam kar dete hain.',
    ],
  ),
  P06: L(
    ['Shadow tiles', 'Parchhaai ki tiles'],
    ['Can one tall tower serve both views?', 'Kya ek ooncha tower dono views ka kaam kar sakta hai?'],
    [
      'A tower where equal heights cross covers a column and a row at once.',
      'Jahan same unchaai milti hai, wahan ka tower column aur row dono cover karta hai.',
    ],
    [
      'A shadow only shows the tallest tower in line. Many models can cast the same two shadows.',
      'Parchhaai mein sirf sabse ooncha dikhta hai. Kai models ki do parchhaaiyan same ho sakti hain.',
    ],
  ),
  P07: L(
    ['Broken mosaic', 'Toota mosaic'],
    ['Which cell can be covered in only one way?', 'Kaunsa cell sirf ek hi tareeke se bhar sakta hai?'],
    ['Start with the tightest corner. Avoid leaving a lonely cell.', 'Sabse tang kone se shuru karo. Akela cell mat chhodo.'],
    [
      'A piece that fits now can seal off a pocket nothing else can fill. Tight spots choose first.',
      'Abhi fit hone wala tukda aisi jagah band kar sakta hai jise koi na bhar sake. Tang jagah pehle.',
    ],
  ),
  P08: L(
    ['Growth rings', 'Badhte ghere'],
    ['Which cells did not grow, and why?', 'Kaunse cells nahi uge, aur kyun?'],
    [
      'A cell that stayed empty rules out more ideas than one that grew.',
      'Jo cell khaali raha, wo uge hue cell se zyada ideas hataata hai.',
    ],
    [
      'Growth follows local neighbours only. The empty cells tell you which rule it cannot be.',
      'Ugna sirf paas ke padosiyon par hai. Khaali cells batate hain ki kaunsa rule nahi ho sakta.',
    ],
  ),
  P09: L(
    ['Moving constellations', 'Chalte taare'],
    ['Are you following the star or the place?', 'Tum taare ko follow kar rahe ho ya jagah ko?'],
    ['Follow one star through every line. Ignore the others.', 'Ek taare ko har line mein follow karo. Baaki ko chhodo.'],
    [
      'Swaps name places, not stars. After the ring turns, a place holds someone new.',
      'Swap jagah ka naam leta hai, taare ka nahi. Ring ghoomne ke baad us jagah koi aur hota hai.',
    ],
  ),
  P10: L(
    ['Prism gate', 'Prism gate'],
    ['What was the last thing done to the emblem?', 'Emblem ke saath aakhri kaam kya hua tha?'],
    ['Undo the last step first, like taking off shoes before socks.', 'Aakhri step pehle ulta karo, jaise moze se pehle joote.'],
    [
      'Turning then flipping is not the same as flipping then turning. Undo in reverse order.',
      'Ghumaakar palatna aur palatkar ghumaana alag hai. Ulte order mein wapas jao.',
    ],
  ),

  D01: L(
    ['One false clue', 'Ek jhoothi baat'],
    ['If this person had the key, how many statements would be true?', 'Agar chaabi iske paas ho, to kitni baatein sach hongi?'],
    [
      'Test each person and count. Do not trust the direct accusation.',
      'Har insaan ko test karo aur gino. Seedhe ilzaam par bharosa mat karo.',
    ],
    [
      'An accusation is just another statement. Only the count of true and false can decide.',
      'Ilzaam bhi bas ek baat hai. Faisla sirf sach-jhooth ki ginti karti hai.',
    ],
  ),
  D02: L(
    ['Seating circle', 'Gol baithak'],
    ['Who can you fix without losing any option?', 'Kise fix karne se koi option nahi jaata?'],
    ['Seat one person anywhere. A circle has no first seat.', 'Ek insaan ko kahin bhi bithao. Circle mein pehli seat nahi hoti.'],
    [
      'Turning the table changes nothing, so the first person is free. Everyone else follows from the clues.',
      'Table ghumane se kuch nahi badalta, isliye pehla insaan free hai. Baaki sab clues se tay hote hain.',
    ],
  ),
  D03: L(
    ['Train ledger', 'Train ka register'],
    ['Which two clues share a person?', 'Kaunse do clues mein ek hi insaan hai?'],
    ['Chain the before-and-after clues. Some pairs may stay open.', 'Pehle-baad wale clues ko jodo. Kuch jodiyan khuli reh sakti hain.'],
    [
      'Clues link into chains. If no chain joins two people, their order is truly unknown.',
      'Clues chain bante hain. Do logon ko koi chain na jode, to unka order sach mein pata nahi.',
    ],
  ),
  D04: L(
    ['Twin alibis', 'Judwa alibi'],
    ['Which room has only one option left?', 'Kis kamre ka sirf ek option bacha hai?'],
    ['Look at it from the room, not only from the person.', 'Kamre ki nazar se bhi dekho, sirf insaan se nahi.'],
    [
      'Ruling out all but one is as good as proof. That works for people, things and rooms alike.',
      'Ek ke alaawa sab hat jaayein to wahi saboot hai. Insaan, cheez, kamra, sab par chalta hai.',
    ],
  ),
  D05: L(
    ['Silent witness', 'Chup gawaah'],
    ['Which question splits the group most evenly?', 'Kaunsa sawaal group ko sabse barabar baant-ta hai?'],
    ['Skip a question if everyone would give the same answer.', 'Jis sawaal ka sabka jawaab same ho, use chhod do.'],
    [
      'A good question removes people whichever answer comes back. A dramatic one may remove nobody.',
      'Achha sawaal dono jawaabon mein log kam karta hai. Dramatic sawaal shaayad kisi ko na hataaye.',
    ],
  ),
  D06: L(
    ['Broken clocks', 'Kharaab ghadiyan'],
    ['If a clock is ahead, should you add or subtract?', 'Ghadi aage ho to jodna hai ya ghataana?'],
    ['Add up all the offsets first, then move once.', 'Pehle saare antar jodo, phir ek baar mein chalo.'],
    [
      'A fast clock shows more than the truth, so you take away. Crossing midnight changes the day too.',
      'Tez ghadi sach se zyada dikhaati hai, isliye ghataate hain. Aadhi raat paar ho to din bhi badalta hai.',
    ],
  ),
  D07: L(
    ['Parcel trail', 'Parcel ka raasta'],
    ['Who holds the parcel just before this line?', 'Is line se theek pehle parcel kiske paas hai?'],
    [
      'Follow one parcel at a time. A repeated swap undoes the first.',
      'Ek baar mein ek parcel follow karo. Dobara wahi swap pehle ko cancel karta hai.',
    ],
    [
      'People swap whatever they hold at that moment. The order of the lines decides everything.',
      'Log wahi badalte hain jo us waqt unke paas hai. Lines ka order hi sab tay karta hai.',
    ],
  ),
  D08: L(
    ['Truth council', 'Sach ki sabha'],
    ['What if this person is lying? Does everything still fit?', 'Agar ye jhooth bol raha ho to? Kya sab phir bhi fit hota hai?'],
    ['Assume one role, follow it through and look for a contradiction.', 'Ek role maan lo, aage badho, aur contradiction dhoondho.'],
    [
      'Each person’s role must agree with whether their words are true. One contradiction settles a role.',
      'Har role ko uski baat ke sach-jhooth se milna chahiye. Ek contradiction role tay kar deta hai.',
    ],
  ),
  D09: L(
    ['Missing evidence', 'Adhoora saboot'],
    ['Is there a rule that forces this, or does it just sound likely?', 'Kya koi rule ise pakka karta hai, ya bas sahi lagta hai?'],
    ['“If A then B” says nothing when A is false.', '“Agar A to B” kuch nahi kehta jab A jhooth ho.'],
    [
      'No proof is not the same as false. Some claims are honestly unknown.',
      'Saboot na hona jhooth hona nahi hai. Kuch baatein sach mein pata nahi hoti.',
    ],
  ),
  D10: L(
    ['Last hearing', 'Aakhri sunwaai'],
    ['Which clue removes someone nobody else removes?', 'Kaunsa clue aise insaan ko hataata hai jise koi aur nahi hataata?'],
    ['Drop any clue that removes no new person.', 'Jo clue kisi naye ko nahi hataata, use chhod do.'],
    [
      'Strong evidence is about overlap. Two medium clues can beat the most striking one.',
      'Mazboot saboot overlap se banta hai. Do theek-thaak clues sabse chamakdaar clue se behtar ho sakte hain.',
    ],
  ),

  T01: L(
    ['River fork', 'Nadi ka mod'],
    ['What will the stream move after your turn?', 'Tumhari chaal ke baad nadi kya le jaayegi?'],
    ['Aim for the level just before the flow, not the final level.', 'Final level nahi, flow se theek pehle ka level socho.'],
    [
      'The stream acts after you do. Water you send upstream arrives downstream on its own.',
      'Nadi tumhare baad chalti hai. Upar bheja paani khud neeche pahunchta hai.',
    ],
  ),
  T02: L(
    ['Light relay', 'Roshni ki relay'],
    ['How many beats does light need to reach that lamp?', 'Us lamp tak roshni ko kitne beats lagte hain?'],
    ['Count back from the last beat along the arrows.', 'Aakhri beat se arrows par ulta gino.'],
    [
      'Each arrow is one beat of delay. Press early for far lamps and late for near ones.',
      'Har arrow ek beat ki deri hai. Door ke lamp ke liye jaldi, paas ke liye der se dabao.',
    ],
  ),
  T03: L(
    ['Rescue line', 'Rescue line'],
    ['Whose gate closes first?', 'Kiska gate sabse pehle band hoga?'],
    ['Among open gates, save the one that closes soonest.', 'Khule gates mein se jo sabse pehle band ho, use pehle bachao.'],
    [
      'Two people can want the same hour. The one with less time left must go first.',
      'Do logon ko ek hi ghanta chahiye ho sakta hai. Jiske paas kam waqt hai, wo pehle.',
    ],
  ),
  T04: L(
    ['Forest watch', 'Jungle ki pehredaari'],
    ['Where will the fire be after your next turn?', 'Tumhare agle turn ke baad aag kahan hogi?'],
    ['Block the narrow pass, not the house door.', 'Ghar ka darwaaza nahi, tang raasta band karo.'],
    [
      'Fire keeps moving while you build. One barrier at a narrow place does the work of three.',
      'Barrier rakhte waqt aag chalti rehti hai. Tang jagah ka ek barrier teen ka kaam karta hai.',
    ],
  ),
  T05: L(
    ['Power grid', 'Bijli ka jaal'],
    ['Can two homes share one long cable?', 'Kya do ghar ek lambe taar ko share kar sakte hain?'],
    ['A shared cable is paid for once. Plan the homes together.', 'Shared taar ek hi baar ginta hai. Gharon ko saath mein plan karo.'],
    [
      'The shortest path for each home is not the cheapest network. Sharing changes the sum.',
      'Har ghar ka sabse chhota raasta milkar sabse sasta network nahi banta. Sharing se jod badalta hai.',
    ],
  ),
  T06: L(
    ['Busy station', 'Bheed wala station'],
    ['Who cannot afford to wait?', 'Kaun intezaar nahi kar sakta?'],
    ['Short jobs first, unless a deadline breaks.', 'Chhote kaam pehle, jab tak koi deadline na toote.'],
    [
      'Everyone behind a long job waits. But one missed deadline ruins a perfect average.',
      'Lambe kaam ke peeche sab rukte hain. Par ek chhooti deadline poora average bigaad deti hai.',
    ],
  ),
  T07: L(
    ['Growing city', 'Badhta sheher'],
    ['How many turns will this farm pay you back?', 'Ye khet kitne turns tak kamaakar dega?'],
    ['Earn early, spend late. Upkeep starts the turn you build.', 'Pehle kamaao, baad mein kharcho. Upkeep usi turn se lagta hai.'],
    [
      'Income grows when you invest early. Buying homes too soon makes every later turn poorer.',
      'Jaldi invest karne se kamaai badhti hai. Ghar jaldi kharidne se har agla turn gareeb hota hai.',
    ],
  ),
  T08: L(
    ['Echo loop', 'Goonj ka chakkar'],
    ['Which lamps feed each other in a circle?', 'Kaunse lamps ek doosre ko chakkar mein chala rahe hain?'],
    ['Pin a lamp inside the loop, not one hanging off it.', 'Loop ke andar wala lamp fix karo, baahar wala nahi.'],
    [
      'A loop with an odd number of reversals can never settle. Breaking it anywhere stops the echo.',
      'Jis loop mein ulte arrows odd hon, wo kabhi nahi rukta. Kahin se bhi todo, goonj ruk jaati hai.',
    ],
  ),
  T09: L(
    ['Alternate future', 'Doosra future'],
    ['Which later event overwrites this one?', 'Baad ka kaunsa event ise mita deta hai?'],
    ['Read the events backward from the goal.', 'Goal se ulta padho.'],
    [
      'A late event can erase an early change. The last event that touches a lamp has the final say.',
      'Baad ka event pehle ka badlaav mita sakta hai. Lamp ko chhoone wala aakhri event hi jeet-ta hai.',
    ],
  ),
  T10: L(
    ['Midnight valley', 'Aadhi raat ki ghaati'],
    ['How many turns until each one runs out?', 'Har ek kitne turns mein khatam hoga?'],
    [
      'Divide the level by the drain. Help the one with the fewest turns.',
      'Level ko drain se bhaag do. Jiske turns sabse kam hain, use bachao.',
    ],
    [
      'The lowest bar is not always in the most danger. Speed matters as much as level.',
      'Sabse chhota bar hamesha sabse zyada khatre mein nahi hota. Raftaar bhi utni hi zaroori hai.',
    ],
  ),

  M01: L(
    ['Lantern steps', 'Laltern ke kadam'],
    ['Can you say the path as a short rhythm?', 'Kya raaste ko chhoti lay mein bol sakte ho?'],
    ['Group the steps in twos or threes.', 'Steps ko do-do ya teen-teen mein baanto.'],
    [
      'Small groups are easier to hold than one long line. The end point alone never tells the path.',
      'Chhote groups lambi line se aasaan hain. Sirf ant dekhkar raasta pata nahi chalta.',
    ],
  ),
  M02: L(
    ['Soundless pulse', 'Khamosh dhadkan'],
    ['How many groups were there?', 'Kitne groups the?'],
    ['Remember the size of each group first, then its shape.', 'Pehle har group ka size yaad karo, phir uska roop.'],
    [
      'Pauses are part of the pattern. They split a long line into pieces you can carry.',
      'Pause bhi pattern ka hissa hain. Wo lambi line ko chhote tukdon mein baant dete hain.',
    ],
  ),
  M03: L(
    ['Vanishing tiles', 'Gaayab hoti tiles'],
    ['Can you read each row like a word?', 'Kya har row ko ek shabd ki tarah padh sakte ho?'],
    ['Link each symbol to its place, especially the repeated ones.', 'Har symbol ko jagah se jodo, khaaskar jo repeat hue.'],
    [
      'Knowing which symbols appeared is half the job. Repeats force you to remember where.',
      'Kaunse symbols the, ye aadha kaam hai. Repeat hone par jagah bhi yaad rakhni padti hai.',
    ],
  ),
  M04: L(
    ['Reverse climb', 'Ulti chadhaai'],
    ['What was the very last one?', 'Sabse aakhri kaunsa tha?'],
    [
      'Say the line forward in small groups, then read the groups backward.',
      'Line ko chhote groups mein seedha bolo, phir groups ulte padho.',
    ],
    [
      'Going backward means holding and turning the line at once. Groups make that possible.',
      'Ulta jaane mein yaad rakhna aur palatna saath hota hai. Groups se ye aasaan hota hai.',
    ],
  ),
  M05: L(
    ['Moving masks', 'Chalte masks'],
    ['Did this swap touch your mask at all?', 'Kya is swap ne tumhare mask ko chhua bhi?'],
    ['Keep only one number in mind, the place of the spirit.', 'Sirf ek number yaad rakho, spirit ki jagah.'],
    [
      'Most swaps do not matter to you. Ignoring them is the skill.',
      'Zyadatar swaps se tumhe farak nahi padta. Unhe ignore karna hi skill hai.',
    ],
  ),
  M06: L(
    ['Selective recall', 'Chunkar yaad'],
    ['Which items can you drop right away?', 'Kaunse items turant chhod sakte ho?'],
    ['Read the cue first. Skip anything that does not match.', 'Pehle cue padho. Jo match na kare use chhod do.'],
    [
      'Memory has limited room. Choosing what not to store is half the win.',
      'Yaaddaasht mein jagah kam hai. Kya nahi rakhna, ye chunna aadhi jeet hai.',
    ],
  ),
  M07: L(
    ['Reflected route', 'Ulta raasta'],
    ['Which two directions trade places?', 'Kaunsi do directions badalti hain?'],
    ['Convert the steps while you study, not while you answer.', 'Dekhte waqt hi steps badal lo, jawaab dete waqt nahi.'],
    [
      'A mirror changes one axis and leaves the other alone. Store the changed version and just replay it.',
      'Mirror ek hi direction jodi badalta hai. Badla hua version yaad karo aur bas dohrao.',
    ],
  ),
  M08: L(
    ['Paired trails', 'Do raaste'],
    ['Which trail does the schedule call next?', 'Schedule ab kis trail ko bulaata hai?'],
    ['Keep a separate finger on each trail.', 'Har trail par alag ungli rakho.'],
    [
      'Two short lines and one schedule are easier than one long mixed line.',
      'Do chhoti lines aur ek schedule, ek lambi mili-juli line se aasaan hain.',
    ],
  ),
  M09: L(
    ['Changing cue', 'Badalta cue'],
    ['Did you store the whole item or only the first cue?', 'Poora item yaad kiya ya sirf pehla cue?'],
    [
      'The new cue uses the other property. Hold shape and colour together.',
      'Naya cue doosri cheez dekhta hai. Shape aur rang dono yaad rakho.',
    ],
    [
      'When the question may change, filtering too early throws away the answer.',
      'Sawaal badal sakta ho to jaldi filter karne se jawaab hi chala jaata hai.',
    ],
  ),
  M10: L(
    ['Hall of selves', 'Aaine ka hall'],
    ['Did you store the landmarks as well as the path?', 'Raaste ke saath nishaan bhi yaad kiye?'],
    ['Reverse the order and also turn each step around.', 'Order ulta karo, aur har step ki direction bhi.'],
    [
      'Going home changes both the order and each direction. Landmarks are a separate memory.',
      'Lautne mein order aur direction dono badalte hain. Nishaan alag yaad hain.',
    ],
  ),

  U01: L(
    ['Black box', 'Kaala dabba'],
    ['Which test would the remaining rules disagree on?', 'Bache hue rules kis test par alag jawaab denge?'],
    ['Testing something all rules agree on teaches nothing.', 'Jis par sab rules same bolein, us test se kuch nahi seekhte.'],
    [
      'A matching example never proves a rule. Only a test that could have failed does.',
      'Match karne wala example rule ko saabit nahi karta. Wahi test karta hai jo galat bhi ho sakta tha.',
    ],
  ),
  U02: L(
    ['Alien abacus', 'Anjaan abacus'],
    ['Would two different operations give the same number here?', 'Kya do alag operations yahan same number denge?'],
    ['Avoid equal numbers and zeros. They hide the difference.', 'Barabar numbers aur 0 se bacho. Wo farak chhupaate hain.'],
    [
      '2 and 2 give 4 for both adding and multiplying. Uneven inputs tell operations apart.',
      '2 aur 2 jodne aur guna karne, dono mein 4 dete hain. Alag inputs hi farak dikhaate hain.',
    ],
  ),
  U03: L(
    ['Fickle compass', 'Nakhrewala compass'],
    ['Have you tested a diagonal?', 'Diagonal test kiya kya?'],
    [
      'One main direction and one diagonal say more than two main ones.',
      'Ek main direction aur ek diagonal, do main directions se zyada batate hain.',
    ],
    [
      'Rules can agree on the four main directions and still differ on diagonals.',
      'Rules chaar main directions par same hokar bhi diagonals par alag ho sakte hain.',
    ],
  ),
  U04: L(
    ['Two machines', 'Do machines'],
    ['For which number does the order make no difference?', 'Kis number par order se farak nahi padta?'],
    ['Work out both orders on paper, then test where they differ.', 'Dono order ka jawaab nikaalo, phir wahan test karo jahan farak ho.'],
    [
      'Some inputs come out equal either way. A useful test is one where the order shows.',
      'Kuch inputs dono order mein same nikalte hain. Kaam ka test wahi jahan order dikhe.',
    ],
  ),
  U05: L(
    ['Hidden weight', 'Chhupa wazan'],
    ['What do you learn if the scale balances?', 'Taraazu barabar rahe to kya pata chalta hai?'],
    ['A balanced scale clears every stone on it.', 'Barabar taraazu apne saare pattharon ko clear kar deta hai.'],
    [
      'A weighing has three results, not two. Leaving stones off the scale is also a test.',
      'Tolne ke teen nateeje hain, do nahi. Patthar baahar rakhna bhi test hai.',
    ],
  ),
  U06: L(
    ['Boundary stones', 'Seema ke patthar'],
    ['How many stones are still possible?', 'Abhi kitne patthar mumkin hain?'],
    ['Test the middle of what is left.', 'Jo bacha hai uske beech mein test karo.'],
    [
      'Halving the range each time finds any boundary quickly, even one at the very edge.',
      'Har baar aadha karne se seema jaldi milti hai, chaahe wo bilkul kinaare par ho.',
    ],
  ),
  U07: L(
    ['Silent automaton', 'Khamosh machine'],
    ['Does the light remember, or only see the last letter?', 'Light ko yaad rehta hai, ya sirf aakhri letter dikhta hai?'],
    ['Try inputs that end the same way but begin differently.', 'Aise inputs try karo jo same khatam hon par alag shuru.'],
    [
      'A machine with memory gives different answers to the same last letter. Order and count both matter.',
      'Yaad rakhne wali machine same aakhri letter par alag jawaab de sakti hai. Order aur ginti dono zaroori.',
    ],
  ),
  U08: L(
    ['Impossible room', 'Namumkin kamra'],
    ['What never changes, whatever step you take?', 'Koi bhi step lo, kya kabhi nahi badalta?'],
    ['Colour the floor like a chessboard and watch your colour.', 'Farsh ko chessboard ki tarah socho aur apna rang dekho.'],
    [
      'If every step keeps something fixed, a goal that breaks it can never be reached. No amount of trying helps.',
      'Har step kuch fixed rakhe, to use todne wala goal kabhi nahi milega. Kitni bhi koshish karo.',
    ],
  ),
  U09: L(
    ['One exception', 'Ek exception'],
    ['Where would these two rules only just differ?', 'Ye do rules kahan bas zara sa alag honge?'],
    ['Try equal numbers, zero and the exact limit.', 'Barabar numbers, 0 aur bilkul limit try karo.'],
    [
      'Almost-right rules fail at the edges. One counterexample is enough to refute them.',
      'Lagbhag sahi rules kinaare par toot-te hain. Ek counterexample kaafi hai.',
    ],
  ),
  U10: L(
    ['The final BHED', 'Aakhri BHED'],
    ['Which single test would separate the most ideas?', 'Kaunsa ek test sabse zyada ideas alag karega?'],
    ['Plan the whole experiment before the first test.', 'Pehle test se pehle poora experiment soch lo.'],
    [
      'The shortest experiment separates every rival at once. You have learnt to doubt your first idea.',
      'Sabse chhota experiment sab ideas ko ek saath alag karta hai. Ab tum apne pehle idea par shak karna jaante ho.',
    ],
  ),
} as const satisfies Record<string, Lesson>

export const GOALS = {
  'goal.gates.split': ['Send all three spirits to different gates.', 'Teeno spirits ko alag-alag gates par bhejo.'],
  'goal.gates.gather': ['Bring all three spirits to the same gate.', 'Teeno spirits ko ek hi gate par lao.'],
  'goal.gates.target': ['Send each spirit to its glowing gate.', 'Har spirit ko uske chamakte gate par bhejo.'],
  'goal.G07': ['Bring everyone ashore in the shown order.', 'Sabko dikhaaye gaye order mein kinaare lao.'],
  'goal.G07.alt': ['The ferry plan is fixed. Predict who lands when.', 'Ferry ka plan fix hai. Batao kaun kab utrega.'],
  'goal.G08': ['Unload the tokens in the shown order.', 'Tokens ko dikhaaye gaye order mein utaaro.'],
  'goal.G08.alt': ['The moves are fixed. Predict the order that comes out.', 'Chaalein fix hain. Batao kis order mein niklenge.'],
  'goal.G09': ['Catch two numbers that add up to the target.', 'Do number pakdo jinka jod target ho.'],
  'goal.G09.alt': ['Catch two numbers whose gap is the target.', 'Do number pakdo jinka antar target ho.'],
  'goal.N01': ['Add weights until both pans are level.', 'Baat rakho jab tak dono palde barabar na hon.'],
  'goal.N01.alt': ['Take weights off until both pans are level.', 'Baat hataao jab tak dono palde barabar na hon.'],
  'goal.N02': ['Make every lamp match its ring.', 'Har lamp ko uske ghere jaisa karo.'],
  'goal.N03': ['Bring every hand to its glowing mark.', 'Har sui ko chamakte nishaan par lao.'],
  'goal.N04': ['Fill the pot to exactly the target share.', 'Matka bilkul target hisse tak bharo.'],
  'goal.N04.alt': ['Remove parts until exactly the target share is left.', 'Tukde hataao jab tak bilkul target hissa na bache.'],
  'goal.N05': ['Build a chain of gears that all mesh.', 'Aisi gear chain banao jisme sab juden.'],
  'goal.N05.alt': ['Build a chain where no neighbours share a divisor.', 'Aisi chain banao jisme padosi koi divisor share na karein.'],
  'goal.N06': ['Load the boat for the value you need.', 'Zaroori keemat ka saamaan naav mein rakho.'],
  'goal.N07': ['Weave a number that obeys every rule.', 'Aisa number banao jo har rule maane.'],
  'goal.N08': ['Find a water level that fits every clue.', 'Paani ka aisa level dhoondho jo har clue maane.'],
  'goal.N09': ['Settle everyone in the fewest transfers.', 'Sabse kam transfers mein sabko settle karo.'],
  'goal.N10': ['Buy what you need within the budget.', 'Budget ke andar zaroorat ka saamaan kharido.'],
  'goal.N10.alt': ['Sell everything and earn enough.', 'Sab becho aur zaroori kamaai karo.'],
  'goal.P01': ['Turn the leaves to match the target.', 'Patte ghumaakar target jaisa karo.'],
  'goal.P02': ['Paint the reflection of the pattern.', 'Pattern ka reflection banao.'],
  'goal.P02.alt': ['The reflection has mistakes. Repair it.', 'Reflection mein galtiyan hain. Theek karo.'],
  'goal.P03': ['Fill the gaps in the woven pattern.', 'Bune hue pattern ki khaali jagah bharo.'],
  'goal.P04': ['Show where the holes are after unfolding.', 'Kholne ke baad chhed kahan honge, dikhaao.'],
  'goal.P04.alt': ['Work out where the folded paper was punched.', 'Pata karo mude kaagaz mein chhed kahan kiya tha.'],
  'goal.P05': ['Tap flowers until the bed is right.', 'Phoolon par tap karo jab tak kyaari sahi na ho.'],
  'goal.P06': ['Build a model that casts both shadows.', 'Aisa model banao jiski dono parchhaaiyan sahi hon.'],
  'goal.P06.alt': ['Carve the block until both shadows fit.', 'Block ko taraasho jab tak dono parchhaaiyan sahi na hon.'],
  'goal.P07': ['Fill the broken wall completely.', 'Tooti deewar poori bharo.'],
  'goal.P08': ['Paint what the missing step looks like.', 'Missing step kaisa dikhega, banao.'],
  'goal.P09': ['Track the stars to their final places.', 'Taaron ko unki aakhri jagah tak track karo.'],
  'goal.P09.alt': ['Find which star reached each place.', 'Pata karo har jagah kaunsa taara pahuncha.'],
  'goal.P10': ['Undo the scramble and rebuild the emblem.', 'Gadbad ulti karke emblem wapas banao.'],
  'goal.D01': ['Work out who has the key.', 'Pata karo chaabi kiske paas hai.'],
  'goal.D01.alt': ['Almost everyone is wrong. Who has the key?', 'Lagbhag sab galat hain. Chaabi kiske paas hai?'],
  'goal.D02': ['Seat everyone so that every clue is true.', 'Sabko aise bithao ki har clue sach ho.'],
  'goal.D02.alt': ['Find the clue that cannot be true.', 'Wo clue dhoondho jo sach nahi ho sakta.'],
  'goal.D03': ['Put the arrivals in order.', 'Aane walon ko order mein lagao.'],
  'goal.D03.alt': ['Find the pair whose order is not settled.', 'Wo jodi dhoondho jiska order pakka nahi.'],
  'goal.D04': ['Match every person, thing and room.', 'Har insaan, cheez aur kamra milaao.'],
  'goal.D05': ['Ask good questions, then name the person.', 'Achhe sawaal poocho, phir insaan ka naam batao.'],
  'goal.D05.alt': ['Ask good questions, then predict one answer.', 'Achhe sawaal poocho, phir ek jawaab predict karo.'],
  'goal.D06': ['Set the true time.', 'Sahi samay lagao.'],
  'goal.D06.alt': ['Set what the broken clock will show.', 'Kharaab ghadi kya dikhaayegi, wo lagao.'],
  'goal.D07': ['Find who ends up with each parcel.', 'Pata karo ant mein parcel kiske paas hai.'],
  'goal.D07.alt': ['Restore the torn line of the ledger.', 'Register ki phati hui line wapas laao.'],
  'goal.D08': ['Decide who is honest and who lies.', 'Tay karo kaun sachcha hai aur kaun jhootha.'],
  'goal.D08.alt': ['Find the person who could not have said that.', 'Wo insaan dhoondho jo ye baat keh hi nahi sakta.'],
  'goal.D09': ['Judge each claim using only the evidence.', 'Sirf saboot dekhkar har daave ka faisla karo.'],
  'goal.D09.alt': ['Choose the fact that would prove the claim.', 'Wo baat chuno jo daave ko saabit kar de.'],
  'goal.D10': ['Present the smallest evidence that names one person.', 'Sabse kam saboot do jo ek hi insaan ka naam bataaye.'],
  'goal.T01': ['Guide the water to the target levels.', 'Paani ko target level tak pahunchao.'],
  'goal.T02': ['Time the switches so the right lamps glow at the end.', 'Switch sahi waqt par dabao taaki ant mein sahi lamps jalein.'],
  'goal.T03': ['Save everyone before the gates close.', 'Gates band hone se pehle sabko bachao.'],
  'goal.T04': ['Protect the homes from the fire.', 'Gharon ko aag se bachao.'],
  'goal.T04.alt': ['Find where the fire began.', 'Pata karo aag kahan se shuru hui.'],
  'goal.T05': ['Light every home within the load limit.', 'Load limit ke andar har ghar roshan karo.'],
  'goal.T06': ['Order the queue so nobody is late.', 'Line aise lagao ki koi late na ho.'],
  'goal.T07': ['Grow the city to its target on time.', 'Sheher ko waqt par target tak pahunchao.'],
  'goal.T08': ['Pin one lamp to calm the alarm.', 'Ek lamp fix karke alarm shaant karo.'],
  'goal.T08.alt': ['Pin one lamp and keep the alarm blinking.', 'Ek lamp fix karo, par alarm blink karta rahe.'],
  'goal.T09': ['Change the fewest events to reach the target.', 'Sabse kam events badalkar target tak pahuncho.'],
  'goal.T09.alt': ['Change the start so the same events reach the target.', 'Shuruaat badlo taaki wahi events target tak pahunchein.'],
  'goal.T10': ['Keep every supply alive until dawn.', 'Subah tak har cheez ko khatam hone se bachao.'],
  'goal.T10.alt': ['Keep everything from boiling over until dawn.', 'Subah tak kuch bhi had se upar na jaane do.'],
  'goal.M01': ['Remember the path and walk it again.', 'Raasta yaad rakho aur phir chalo.'],
  'goal.M01.alt': ['Remember the path and walk back to the start.', 'Raasta yaad rakho aur shuruaat par lauto.'],
  'goal.M02': ['Remember the pulse and replay it.', 'Pulse yaad rakho aur dohrao.'],
  'goal.M02.alt': ['Remember the pulse and count each group.', 'Pulse yaad rakho aur har group gino.'],
  'goal.M03': ['Restore the tiles that vanish.', 'Gaayab hui tiles wapas lao.'],
  'goal.M03.alt': ['Spot the tiles that changed.', 'Badli hui tiles pakdo.'],
  'goal.M04': ['Remember the line and enter it backward.', 'Line yaad rakho aur ulti daalo.'],
  'goal.M04.alt': ['Fill the gaps in the reversed line.', 'Ulti line ki khaali jagah bharo.'],
  'goal.M05': ['Follow the mask that hides the spirit.', 'Spirit wale mask ko follow karo.'],
  'goal.M05.alt': ['Work out where the spirit began.', 'Pata karo spirit shuru mein kahan thi.'],
  'goal.M06': ['Remember only what the cue asks for.', 'Sirf wahi yaad rakho jo cue maange.'],
  'goal.M07': ['Walk the remembered path on the mirrored map.', 'Yaad kiya raasta mirror nakshe par chalo.'],
  'goal.M08': ['Weave two remembered trails together.', 'Do yaad ki hui trails ko saath buno.'],
  'goal.M08.alt': ['Pull trail B out of the mixed line.', 'Mili hui line se trail B alag karo.'],
  'goal.M09': ['Remember it all. The question will change.', 'Sab yaad rakho. Sawaal badlega.'],
  'goal.M10': ['Recall the route, then spot the changed landmark.', 'Raasta yaad karo, phir badla hua nishaan pakdo.'],
  'goal.U01': ['Test items until only one rule survives.', 'Test karo jab tak sirf ek rule na bache.'],
  'goal.U01.alt': ['Test items, then predict one answer for certain.', 'Test karo, phir ek jawaab pakke yaqeen se batao.'],
  'goal.U02': ['Discover what the abacus does.', 'Pata karo abacus kya karta hai.'],
  'goal.U02.alt': ['Test the abacus, then predict one result.', 'Abacus test karo, phir ek nateeja predict karo.'],
  'goal.U03': ['Discover how the compass misleads you.', 'Pata karo compass kaise dhokha deta hai.'],
  'goal.U03.alt': ['Test the compass, then predict one direction.', 'Compass test karo, phir ek direction predict karo.'],
  'goal.U04': ['Discover the order of the machines.', 'Machines ka order pata karo.'],
  'goal.U04.alt': ['Test the machines, then predict one output.', 'Machines test karo, phir ek output predict karo.'],
  'goal.U05': ['Find the odd stone with few weighings.', 'Kam baar tolkar alag patthar dhoondho.'],
  'goal.U06': ['Find the exact boundary with few tests.', 'Kam tests mein bilkul sahi seema dhoondho.'],
  'goal.U07': ['Discover what makes the light turn on.', 'Pata karo light kis baat par jalti hai.'],
  'goal.U07.alt': ['Test the machine, then predict one light.', 'Machine test karo, phir ek light predict karo.'],
  'goal.U08': ['Find the goal nobody can ever reach.', 'Wo jagah dhoondho jahan koi kabhi nahi pahunch sakta.'],
  'goal.U08.alt': ['Find the only goal that can be reached.', 'Wo ek jagah dhoondho jahan pahunch sakte hain.'],
  'goal.U09': ['Break the almost-right rule with one example.', 'Lagbhag sahi rule ko ek example se todo.'],
  'goal.U09.alt': ['Find one place where the two rules agree.', 'Ek jagah dhoondho jahan dono rules same hon.'],
  'goal.U10': ['Design the shortest experiment that proves the rule.', 'Rule saabit karne wala sabse chhota experiment banao.'],
  'goal.U10.alt': ['Design an experiment, then predict one answer.', 'Experiment banao, phir ek jawaab predict karo.'],
} as const satisfies Record<string, Pair>

/** Boss names stay the same in both languages. Each has one line before and one after the fight. */
export const BOSSES = {
  G10: [
    'Gate Keeper Bhuli',
    ['I sort every guest. Can you?', 'Main har mehmaan ko sort karti hoon. Tum kar paoge?'],
    ['You sorted me as well.', 'Tumne to mujhe bhi sort kar diya.'],
  ],
  G20: [
    'The Rail Ghost',
    ['My train always leaves a remainder.', 'Meri train hamesha remainder chhodti hai.'],
    ['Zero left over. Well ridden.', 'Kuch nahi bacha. Badhiya safar.'],
  ],
  G30: [
    'Two-Faced Lantern',
    ['Even or odd, I change my mind last.', 'Even ya odd, main aakhir mein mann badalta hoon.'],
    ['You saw both my faces.', 'Tumne mere dono chehre dekh liye.'],
  ],
  G40: [
    'Cliff Porter Jhumar',
    ['What you bury first, you find last.', 'Jo pehle dabaoge, wo aakhir mein milega.'],
    ['Nothing stayed buried from you.', 'Tumse kuch dabaa nahi raha.'],
  ],
  G50: [
    'The Valley Echo',
    ['I remember everything you forget.', 'Jo tum bhoolte ho, mujhe sab yaad hai.'],
    ['Then remember this. You won.', 'To ye bhi yaad rahega. Tum jeete.'],
  ],
  N10: [
    'Odd Uncle Visham',
    ['Twice is the same as never.', 'Do baar karna, na karne jaisa hai.'],
    ['An odd result. You win.', 'Ajeeb nateeja. Tum jeete.'],
  ],
  N20: [
    'Miller of Fractions',
    ['I always keep a small share.', 'Main hamesha ek chhota hissa rakh leta hoon.'],
    ['You counted every crumb.', 'Tumne har daana gin liya.'],
  ],
  N30: [
    'Captain Overload',
    ['The shiniest cargo sinks boats.', 'Sabse chamakta saamaan naav dubota hai.'],
    ['Perfectly loaded. Sail on.', 'Bilkul sahi load. Aage badho.'],
  ],
  N40: ['Well Mother', ['Two clues, one depth.', 'Do clues, ek gehraai.'], ['You reached my floor.', 'Tum mere tal tak pahunch gaye.']],
  N50: [
    'The Eclipse Trader',
    ['A bargain today, a fee forever.', 'Aaj sasta, fee hamesha.'],
    ['Fair trade. The market is yours.', 'Barabar ka sauda. Baazaar tumhara.'],
  ],
  P10: [
    'Lake Twin',
    ['Copy me and you lose.', 'Meri copy karoge to haaroge.'],
    ['You reflected. I only repeated.', 'Tumne reflect kiya. Maine bas dohraaya.'],
  ],
  P20: [
    'Paper Monk',
    ['One hole. How many truths?', 'Ek chhed. Kitne sach?'],
    ['Every crease has opened for you.', 'Har mod tumhare liye khul gaya.'],
  ],
  P30: [
    'Shadow Mason',
    ['You see my walls, not my bricks.', 'Tumhe deewar dikhti hai, eentein nahi.'],
    ['You built it with fewer than I did.', 'Tumne mujhse kam mein bana diya.'],
  ],
  P40: [
    'The Slow Garden',
    ['I grow by a rule I will not say.', 'Main ek rule se badhta hoon, bataunga nahi.'],
    ['You read it in my empty corners.', 'Tumne khaali konon mein padh liya.'],
  ],
  P50: [
    'Prism Queen Indra',
    ['Order is the only magic.', 'Order hi asli jaadu hai.'],
    ['The emblem is whole again.', 'Emblem phir poora ho gaya.'],
  ],
  D10: [
    'The Round Table',
    ['One of us sits on a lie.', 'Hum mein se ek jhooth par baitha hai.'],
    ['Everyone is in the right seat.', 'Sab apni sahi jagah par hain.'],
  ],
  D20: [
    'The Twin Butlers',
    ['We were both somewhere else.', 'Hum dono kahin aur the.'],
    ['No alibi survives you.', 'Tumhare saamne koi alibi nahi tikta.'],
  ],
  D30: [
    'The Midnight Clerk',
    ['By my clock you are already late.', 'Meri ghadi se tum pehle hi late ho.'],
    ['Right on time, on the right day.', 'Sahi waqt, sahi din.'],
  ],
  D40: [
    'Speaker of the Council',
    ['If I lie, then nothing I said is true.', 'Agar main jhooth bolun, to meri koi baat sach nahi.'],
    ['And that was the truth.', 'Aur yahi sach tha.'],
  ],
  D50: [
    'The Last Judge',
    ['Bring me little, but bring me enough.', 'Kam laao, par kaafi laao.'],
    ['Case closed. No clue wasted.', 'Case band. Ek bhi clue bekaar nahi gaya.'],
  ],
  T10: [
    'The Relay Twins',
    ['We are always one beat ahead.', 'Hum hamesha ek beat aage hain.'],
    ['You counted our delay.', 'Tumne hamari deri gin li.'],
  ],
  T20: ['Old Ember', ['I only need one gap.', 'Mujhe bas ek raasta chahiye.'], ['You left me none.', 'Tumne ek bhi nahi chhoda.']],
  T30: [
    'Station Master Ghanti',
    ['The queue has never once been fair.', 'Line kabhi barabar nahi rahi.'],
    ['Nobody waited too long today.', 'Aaj kisi ne zyada intezaar nahi kiya.'],
  ],
  T40: ['The Endless Bell', ['I ring because I rang.', 'Main bajti hoon kyunki main baji thi.'], ['Quiet at last.', 'Aakhir shaanti.']],
  T50: [
    'Midnight Itself',
    ['Everything runs out. Even you.', 'Sab khatam hota hai. Tum bhi.'],
    ['And yet it is morning.', 'Phir bhi subah ho gayi.'],
  ],
  M10: ['The Silent Drummer', ['Did you hear that? Exactly.', 'Suna? Bilkul nahi.'], ['You kept my beat.', 'Tumne meri lay pakad li.']],
  M20: [
    'The Backward Guide',
    ['Goodbye! Shall we begin?', 'Alvida! Shuru karein?'],
    ['Hello. You have finished.', 'Namaste. Tum khatam kar chuke.'],
  ],
  M30: [
    'The Mask Seller',
    ['Watch closely. Or do not.', 'Dhyaan se dekho. Ya mat dekho.'],
    ['You never lost sight of it.', 'Tumhari nazar kabhi nahi hati.'],
  ],
  M40: [
    'The Two Walkers',
    ['We tell one story, badly.', 'Hum ek hi kahaani sunaate hain, kharaab tareeke se.'],
    ['You told it for us.', 'Tumne hamaare liye suna di.'],
  ],
  M50: [
    'Your Other Self',
    ['I know every shortcut you take.', 'Mujhe tumhara har shortcut pata hai.'],
    ['Then you know I took none.', 'To tumhe pata hai maine koi nahi liya.'],
  ],
  U10: [
    'The Counting Stranger',
    ['Two and two. What did I do?', 'Do aur do. Maine kya kiya?'],
    ['You asked the right question.', 'Tumne sahi sawaal poocha.'],
  ],
  U20: [
    'The Upside-Down Pilot',
    ['North is wherever I say.', 'North wahi hai jo main kahoon.'],
    ['You found your own way.', 'Tumne apna raasta khud dhoondha.'],
  ],
  U30: [
    'The Weightless Merchant',
    ['All my stones are the same. Nearly.', 'Mere saare patthar same hain. Lagbhag.'],
    ['Nearly was all you needed.', 'Tumhare liye lagbhag hi kaafi tha.'],
  ],
  U40: [
    'The Locked Room',
    ['Keep walking. You will get there.', 'Chalte raho. Pahunch jaoge.'],
    ['You knew when to stop walking.', 'Tumhe pata tha kab rukna hai.'],
  ],
  U50: [
    'BHED',
    ['You have beaten every rule but your own.', 'Tumne har rule haraaya, apna chhodkar.'],
    ['Now you know how you think.', 'Ab tum jaante ho tum kaise sochte ho.'],
  ],
} as const satisfies Record<string, readonly [string, Pair, Pair]>
