// Everything editable lives here: finishes, prices, screens, FAQ and policies.
const FINISHES = [
  { id:'garnet',  name:'Garnet',  body:'#8f1528', metal:'#c2646c', key:'#f3b9a8', g1:'#7c1527', g2:'#1d0509', pop:'#f3a79b', sky:['#ffd9c2','#ef7a63','#a81c34','#4d0a18'] },
  { id:'fjord',   name:'Fjord',   body:'#0c5560', metal:'#5f9aa1', key:'#f2c08a', g1:'#0d5561', g2:'#031a20', pop:'#9adfe0', sky:['#f7ecd2','#8fcfca','#1d7c88','#07343d'] },
  { id:'saffron', name:'Saffron', body:'#c67c0c', metal:'#dcae5c', key:'#7c1f12', g1:'#8a4f06', g2:'#231202', pop:'#ffd28a', sky:['#fff1c9','#f8bd4a','#c8700f','#58290a'] },
  { id:'chalk',   name:'Chalk',   body:'#d9d2c7', metal:'#cfcac2', key:'#c4412e', g1:'#6b635b', g2:'#1b1815', pop:'#ffc9b5', sky:['#fffaf1','#ddd0c0','#a08d7c','#463b34'] },
];
const STORAGE = [ { gb:'256 GB', price:899 }, { gb:'512 GB', price:1019 }, { gb:'1 TB', price:1199 } ];
const LAYERS = [
  ['Cover glass','0.6 mm, tempered'], ['Display','6.3 inch OLED'], ['Frame and board','Recycled aluminium'],
  ['Battery','4,900 mAh'], ['Charging coil','25 W wireless'], ['Fluted back','Reeded glass'],
];
const PAGES = [
  { name:'Weather', text:'The whole sky, hour by hour. The window brightens and dims with the real one.' },
  { name:'Camera',  text:'A clear view and one shutter. Zoom and light sit under your thumb.' },
  { name:'Music',   text:'Cover art up front, controls big enough to use without looking.' },
  { name:'Maps',    text:'Your route is the brightest thing on the screen, with the next turn on top.' },
];
const SPECS = [
  ['6.3 in','OLED display, 120 Hz, readable in full sun'], ['2 days','of ordinary use from a 4,900 mAh battery'],
  ['1 inch','sensor behind a single 26 mm lens'], ['6 m','water resistance for up to 30 minutes'],
  ['8','screws hold it together, with no glue'], ['7 years','of software and security updates'],
];
const FAQS = [
  ['How long does the battery last?','About two days of ordinary use: messages, maps, music and a few hours of screen time. Heavy video or gaming brings that closer to one.'],
  ['How fast does it charge?','A 45 W wired charger takes it from empty to half in about 25 minutes. Wireless charging runs at up to 25 W.'],
  ['Is it waterproof?','It is water resistant to six metres for 30 minutes in fresh water. Rinse it after salt water, and let the port dry before you charge.'],
  ['Why is there only one camera lens?','One large sensor gathers more light than several small ones. Zoom to 2x uses the centre of that sensor, so detail holds up.'],
  ['Can I repair it myself?','Yes. Undo eight screws and the back lifts off. The battery, screen and charging port are separate parts you can swap with one screwdriver.'],
  ['Will my SIM work?','It takes one physical nano-SIM and holds up to eight eSIMs, two of them active at a time.'],
  ['What comes in the box?','The phone, a one-metre USB-C cable and the screwdriver. There is no charger in the box.'],
  ['How do I move from my old phone?','Lay the two phones side by side and follow the prompt. Photos, contacts, messages and most apps copy across over Wi-Fi.'],
  ['Which finish hides fingerprints best?','Chalk, then Saffron. The fluted back on every finish also breaks up marks where your hand rests.'],
];
const LEGAL = {
  terms:['Terms',[
    ['What this site is','Oriel is a design concept. The phone, its specifications and its prices are made up for demonstration, and no contract of sale is formed here.'],
    ['Using the site','You may browse, swipe and build as much as you like. Please don’t present the site as a real shop or take payments through it.'],
    ['The bag','Adding a phone to the bag saves your choice so you can see how the shop works. It doesn’t reserve stock or charge you.'],
    ['Changes and limits','The design can change at any time. The site is offered as it is, with no promise that it will always be available.'],
  ]],
  privacy:['Privacy',[
    ['What we collect','Nothing. The site has no accounts, analytics, advertising or trackers.'],
    ['What stays with you','Your chosen finish, storage and bag are kept in your own browser. They are never sent to us.'],
    ['Payment details','The site never asks for a name, address or card number. If a page that looks like this one does, leave it.'],
    ['Removing your data','Empty the bag, or clear this site’s data in your browser settings, and it is gone.'],
  ]],
  returns:['Returns and repair',[
    ['Sample returns policy','A phone could be returned within 30 days in any condition short of damage, with return postage paid.'],
    ['Sample warranty','Two years for faults in parts or making. Opening the phone yourself would not end the warranty.'],
    ['Repairs','Batteries, screens, ports and backs would be sold separately for at least seven years.'],
    ['Where this stands','These describe how the concept would work. As nothing is sold here, there is nothing to send back.'],
  ]],
  cookies:['Storage',[
    ['Cookies','This site sets none.'],
    ['Browser storage','One entry, named “oriel”, remembers your finish, storage size and bag between visits.'],
    ['Outside services','Fonts, code and the 3D phone are all served with the site itself.'],
    ['Turning it off','If your browser blocks storage the site still works. It just forgets your choices when you leave.'],
  ]],
};
