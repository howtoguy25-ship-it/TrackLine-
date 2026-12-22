import { appId } from './engine/render-ios.js';
export const siteReadme = (s) => `${s.name}
${'='.repeat(s.name.length)}

This folder is your whole website. It is plain HTML, CSS and JavaScript, so there is nothing to
install and nothing to build. You own it.

PUT IT ONLINE
Upload everything in this folder to any web host. Three easy ways:
- Netlify: go to app.netlify.com/drop and drag this folder in.
- Cloudflare Pages: create a project, choose "Upload assets", pick this folder.
- Any cPanel or FTP host: upload the contents into public_html.

SEE IT ON YOUR COMPUTER FIRST
Open a terminal in this folder and run:  npx serve
(Opening index.html by double-clicking works for the text, but browsers limit 3D and fonts that way.)

ORDERS, BOOKINGS AND MESSAGES
Open assets/config.js in any text editor.
- email: where orders and messages go. The visitor's email app opens with everything filled in.
- endpoint: if you use a form service that accepts JSON, paste its address here instead.
To take cards, set a Stripe Payment Link on a product before you export. "Buy now" then goes
straight to it.

CHECK BEFORE YOU PUBLISH
${s.starter.length ? s.starter.map((x) => '- ' + x).join('\n') : '- Read every page once.'}

Fonts are open source (SIL Open Font License). 3D engine: three.js (MIT).
`;
export const appReadme = (s) => `# ${s.name} for iPhone and iPad

This is a complete React Native project made with Expo. You own it.

## Try it on your phone (5 minutes, any computer)
1. Install Node.js 20 or newer from nodejs.org
2. In this folder run: npm install
3. Then run: npx expo start
4. Install "Expo Go" from the App Store and scan the code on screen

## Put it on the App Store (no Mac needed)
You need an Apple Developer account (Apple charges US$99 a year) and a free account at expo.dev.
1. npx eas-cli login
2. npx eas-cli build --platform ios --profile production
   Expo builds the app in the cloud and signs it with your Apple account.
3. npx eas-cli submit --platform ios
Apple reviews every app before it goes live. Your app id is ${appId(s)}. You can change it in
app.json before the first build, but not after.

On a Mac with Xcode you can also run: npx expo run:ios

## Change things
- src/spec.json holds the name, colours, items, prices and text.
- src/screens holds the screens.
- assets/icon.png is the app icon.

## Check before you publish
${s.starter.length ? s.starter.map((x) => '- ' + x).join('\n') : '- Open every screen once.'}
`;
