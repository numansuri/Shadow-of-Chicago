// LIGHTS OUT. What happens in the five chapters, where, and what everybody says. How it is played is in story.js.
// Places are metres on the real map: x east, y up, z south. yaw: 0 looks south, PI north, PI/2 east.
// A line is [who, what, how it is spoken]; the recordings in assets/voice are made from it with tools/build-voices.mjs.
// A film is a list of camera moves; with rel the camera is measured from the ninja: right, up, behind.
export const CAST = {
  mara: { name: 'MARA', id: 'mara ellis', sex: 'female', age: 38, radio: true, voice: 'Kore', style: 'a former train dispatcher speaking over the radio' }, dez: { name: 'DEZ', id: 'dez', sex: 'male', age: 64, voice: 'Algenib', style: 'a friendly old Chicago doorman' },
  call: { name: 'DEZ', id: 'dez', sex: 'male', age: 64, radio: true, voice: 'Algenib', style: 'a friendly old Chicago doorman on the phone' },
  vance: { name: 'VANCE', id: 'adrian vance', sex: 'male', age: 51, deep: true, voice: 'Algieba', style: 'a rich, powerful man who never hurries' }, gold: { name: 'GOLD MASK', id: 'gold mask', sex: 'male', age: 40, foe: true, voice: 'Alnilam', style: 'a masked swordsman, deep voice' }
};
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S = 0;

export const CHAPTERS = [
  {
    title: 'WORD ON STATE STREET', line: 'Seven nights. Seven blocks. Always at two in the morning.', time: 'sunset', start: [7.6, 0.15, -292, N], dez: { at: [10.2, -372], yaw: W },
    steps: [
      { do: 'scene', shots: [{ from: [-5, 44, -258], to: [-4, 19, -322], at: [16, 15, -384], secs: 9, fov: 50 }, { from: [10.6, 1.0, -286.6], to: [9.2, 1.45, -288.4], at: 'ninja', up: 1.45, secs: 7, fov: 40 }], lines: [
        ['mara', "Shadow, it's Mara. Every night at two, one block of this city goes dark. When the lights come back, everything worth taking is gone.", 'low and serious, close to the microphone'],
        ['mara', 'I ran the trains here for eleven years, and I saw it on my board. My boss told me to go home and get some sleep.', 'dry, a little bitter'],
        ['mara', "So it's you and me. There's a doorman at the Chicago Theatre, Dez. He saw who does it. Go and talk to him.", 'calm, determined']] },
      { do: 'go', goal: 'Find Dez, the doorman, at the Chicago Theatre', hint: 'WASD to move, SHIFT to run', at: [9.4, 0.15, -370], r: 7 },
      { do: 'talk', goal: 'Talk to Dez', hint: 'Press G next to him', lines: [
        ['dez', "You're the one from the rooftops. Good. I was hoping you were real.", 'relieved, warm, keeping his voice down'],
        ['dez', "It's men in masks. Four nights in a row they carried black boxes up to the 'L'. Then the lights go out.", 'low, telling a secret'],
        ['dez', 'Their boss wears a gold mask. He stands on the Wabash platform like he owns it.', 'low, uneasy'],
        ['dez', "And, uh... don't turn around.", 'suddenly whispering, scared']] },
      { do: 'scene', squad: 'now', shots: [{ from: [11.2, 1.5, -368.4], to: [10.4, 1.7, -369.8], at: [6.5, 1.3, -392], secs: 3.4, fov: 48 }], lines: [['mara', 'They followed you. Blade out!', 'sharp, urgent']], quick: true },
      { do: 'fight', goal: 'Beat the Syndicate', hint: 'Left-click to strike. When you see the red !, press C', dez: 'cower', squad: [{ type: 'ronin', at: [7, 0.15, -389], yaw: S }, { type: 'ronin', at: [9.6, 0.15, -393], yaw: S }, { type: 'ronin', at: [6.4, 0.15, -398], yaw: S }] },
      { do: 'say', dez: 'wave', lines: [['dez', 'Thirty years I have worked that door. I never saw anything like that.', 'out of breath, amazed'], ['mara', "Dez, get inside and lock up. Shadow, go to Wabash and Washington, up on the platform. Let's meet this gold mask.", 'quick, in command']] }]
  },
  {
    title: 'ABOVE THE STREET', line: 'The trains never stop. Neither do they.', time: 'night', start: [121, 0.15, -196, S], people: 0.55,
    steps: [
      { do: 'scene', shots: [{ from: [133, 15.5, -205], to: [133, 13, -150], at: [131, 9.5, -60], secs: 6.5, fov: 52 }], lines: [['mara', 'The tracks run right over your head. Use the hook to get up there. And stay off the third rail. I mean it.', 'calm, then stern']] },
      { do: 'go', goal: "Get up to the 'L' platform", hint: 'Look up at an edge, then F or right-click', at: [129, 8.7, -66], r: 15, minY: 7.6 },
      { do: 'fight', goal: 'Take the key card from Gold Mask', lines: [['gold', 'The shadow himself. He said you would come.', 'slow, amused, dangerous']], squad: [{ type: 'captain', name: 'GOLD MASK', at: [129, 8.6, -40], yaw: N, hp: 230 }, { type: 'enforcer', at: [129, 8.6, -50], yaw: N }, { type: 'ronin', at: [129, 8.6, -31], yaw: N }] },
      { do: 'ride', goal: "Ride the 'L'", hint: 'It stops for a few seconds. Double-jump or hook onto the roof', from: [129, -52], secs: 20, lines: [['mara', 'He dropped a key card. Hold it to your earpiece, I can read the chip.', 'quick, excited'], ['mara', "More of them are coming up the stairs. Don't fight the whole block. Take the next train.", 'urgent']],
        aboard: [['mara', "Okay, I have it. It's a timer for three signal boxes, on three roofs around State Street.", 'concentrated, reading'], ['mara', 'When all three fire together, it is not one block that goes dark. It is the whole city. Tonight.', 'shocked, quiet']] }]
  },
  {
    title: 'THREE BLACK BOXES', line: 'Four minutes. Three roofs.', time: 'night', moon: 3.2, start: [22, 53.9, -200, S], people: 0.6,
    steps: [
      { do: 'scene', shots: [{ rel: true, from: [2.1, 3.1, 5.4], to: [1.3, 2.1, 3.1], at: [-1, 1.2, -26], secs: 4.6, fov: 52 }, { from: [-37, 30, -225.5], to: [-42, 26.8, -229.5], at: [-52, 23, -238], secs: 4, fov: 42 }], lines: [['mara', 'Three roofs, three boxes. Cut the cables, in any order. They fire in four minutes.', 'tense, clear']] },
      { do: 'cut', goal: 'Cut the signal boxes', hint: 'Strike them with the sword', secs: 240, late: 'THE LIGHTS WENT OUT', boxes: [[-52, 22.25, -238], [28, 26.2, -364], [20, 69.65, -87]], after: [[['mara', 'One down. Two to go.', 'tense, encouraging']], [['mara', "That's two. One left, go!", 'excited, urgent']], []],
        squad: [{ type: 'ronin', at: [-58, 22.25, -236.5], yaw: E }, { type: 'ronin', at: [-46, 22.25, -239], yaw: W }, { type: 'enforcer', at: [21, 26.2, -361], yaw: E }, { type: 'enforcer', at: [28, 69.65, -83], yaw: W }, { type: 'ronin', at: [18, 69.65, -78], yaw: S }] },
      { do: 'say', lines: [['mara', "That's all three. The power is steady. We did it!", 'relieved, laughing'], ['mara', "Wait. Dez isn't picking up his phone. Something is wrong.", 'worried']] }]
  },
  {
    title: 'UNDER THE BRIDGES', line: 'Somebody talked. Somebody listened.', time: 'rain', start: [-60, 0.15, -546, W], people: 0.5, dez: { at: [-150.5, -569.5], y: -4.8, yaw: W, pose: 'cower' },
    steps: [
      { do: 'scene', shots: [{ from: [-128, 7, -606], to: [-138, 3.5, -596], at: [-158, -3.6, -569], secs: 6.5, fov: 44 }], lines: [['mara', "Dez's phone is on the Riverwalk, by the Dearborn Street bridge. It hasn't moved in ten minutes. Hurry.", 'worried, urgent']] },
      { do: 'go', goal: 'Get down to the Riverwalk at Dearborn', at: [-163, -4.8, -570], r: 17, maxY: 1.5 },
      { do: 'fight', goal: 'Free Dez', dez: 'cower', lines: [['gold', 'You again. The old man talked too much. Now you will both be quiet.', 'cold, threatening']], squad: [{ type: 'captain', name: 'GOLD MASK', at: [-157, -4.8, -570], yaw: W, hp: 230 }, { type: 'ronin', at: [-166, -4.8, -567.5], yaw: E }, { type: 'ronin', at: [-172, -4.8, -572], yaw: E }, { type: 'enforcer', at: [-179, -4.8, -569.5], yaw: E }] },
      { do: 'talk', goal: 'Talk to Dez', hint: 'Press G next to him', lines: [
        ['dez', "I'm fine, I'm fine. My knees are sixty-four, but I'm fine.", 'out of breath, shaky, trying to joke'],
        ['dez', 'I heard them say a name. Adrian Vance. The security guy from the billboards. The masks work for him.', 'low, serious'],
        ['dez', 'And there is a fourth box. A big one, on top of the Willis Tower. They turn it on at midnight.', 'urgent, worried'],
        ['mara', 'Vance sells this city its alarms. And then he turns off the lights and robs it. Of course he does.', 'bitter, angry']] }]
  },
  {
    title: 'LIGHTS OUT', line: 'A hundred and ten floors.', time: 'night', moon: 3.4, start: [-613, 0.15, 336, W], people: 0.4,
    steps: [
      { do: 'scene', shots: [{ from: [-560, 90, 392], to: [-566, 300, 398], at: [-676, 170, 336], at2: [-688, 430, 336], secs: 7.5, fov: 58 }], lines: [['mara', 'His men hold the elevators. You will have to climb the outside.', 'serious'], ['mara', 'Hook onto the glass, let it pull you up, and hook again before you fall.', 'calm, precise']] },
      { do: 'go', goal: 'Climb the Willis Tower', hint: 'Look up at the wall and hook again and again (F or right-click)', at: [-688, 442, 336], r: 40, minY: 441, climb: true, say: [[130, ['mara', "Don't look down. Actually, do. It's beautiful from up there, isn't it?", 'soft, smiling']], [300, ['mara', 'Almost there. The wind is getting stronger. Hook, pull, and hook again.', 'tense, encouraging']]] },
      { do: 'scene', put: [-690.4, 442.05, 344.6, N], box: [-689, 442, 328.6], boss: true, dark: 1, shots: [{ rel: true, from: [1.5, 2.15, 2.9], to: [0.95, 1.95, 2.1], at: [-0.9, 1.25, -11], secs: 6, fov: 48 }, { from: [-691.3, 442.75, 336.2], to: [-690.5, 443.25, 335.1], at: 'boss', up: 1.5, secs: 8, fov: 38 }, { from: [-661.5, 450, 351], to: [-660, 449.5, 350.4], at: [-190, 90, -60], secs: 7, fov: 58 }], lines: [
        ['vance', 'Do you know what people pay me when the lights go out? Anything. They pay anything.', 'smooth, proud, quiet'], ['vance', 'We had the same teacher, you and I. He taught you to hide in the dark. He taught me to own it.', 'smooth, slow, cold'], ['mara', 'The whole city just went black! Stop him, and then cut that box!', 'shocked, shouting']] },
      { do: 'boss', goal: 'Beat Adrian Vance', hint: 'He blocks when you strike too often. Dodge his blow with C, then hit back', floor: 430, dark: 1, box: [-689, 442, 328.6], squad: [{ type: 'captain', name: 'ADRIAN VANCE', boss: true, at: [-689, 442, 332], yaw: -0.1, hp: 600, color: '#dfe7f2', shine: 4.8, eye: '#8fe6ff', blade: '#7fd8ff', arch: { damage: 21, speed: 7.4, trail: 4 } }],
        phases: [{ line: ['vance', 'Good. Our teacher always said you were the quick one.', 'out of breath, amused'], help: [{ type: 'ronin', at: [-707, 442, 345], yaw: E }, { type: 'ronin', at: [-669, 442, 327], yaw: W }] }, { line: ['vance', 'Enough! All of you, take him!', 'furious, shouting'], help: [{ type: 'enforcer', at: [-707, 442, 327], yaw: E }, { type: 'ronin', at: [-669, 442, 345], yaw: W }] }] },
      { do: 'cut', goal: 'Cut the last box', dark: 1, floor: 430, boxes: [[-689, 442, 328.6]], hits: 3, lines: [['mara', 'He is down! Now the box. Cut it!', 'excited, urgent']], after: [[]] },
      { do: 'scene', lightsOn: true, put: [-669.5, 442.05, 344.4, 2.27], shots: [{ from: [-660, 449.5, 350.4], to: [-655, 447, 346], at: [-190, 90, -60], secs: 8.5, fov: 58 }, { rel: true, from: [-1.5, 1.35, -2.7], to: [-1.0, 1.6, -2.3], at: 'ninja', up: 1.5, secs: 5, fov: 42 }], lines: [['mara', 'The lights are coming back. Block by block. Oh, look at that.', 'moved, quiet'], ['mara', 'Nobody down there will ever know it was you. But I will.', 'soft, proud']] },
      { do: 'glide', goal: 'Jump, and glide home', hint: 'Hold SPACE in the air to glide', time: 'sunset', lines: [['mara', 'The sun is coming up. Go home, Shadow. Take the fast way down.', 'soft, smiling']] },
      { do: 'say', lines: [['call', "Hey, it's Dez. Come by the theatre sometime. You get in for free now. For life.", 'happy, warm']] }]
  }
];
