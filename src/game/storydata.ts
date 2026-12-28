/**
 * storydata.ts — "The Lighthouse Lamps", the story that runs through the whole game.
 *
 * A storm blew the nine lamps out of the Lighthouse on Adventure Island and scattered them through
 * the travel gates: to the city, the Moon, the Sky Islands, the resort, and back to Bible times.
 * In every place, the people need help first. Help them and they show you where the lamp fell;
 * each lamp flies home, and the Lighthouse shines a little brighter. When all nine are home, the
 * Lighthouse shines across the whole sea.
 *
 * The theme is Matthew 5:14-16: you are the light of the world, and your light shines through the
 * good you do. The last lamp comes from the stable in Bethlehem: Jesus is the Light of the World.
 *
 * Each chapter is a short adventure in one place, built from things that are already there
 * (jobs, quests, shops, rides), so there is always a reason to go somewhere and do something.
 * Verses are KJV. Story progress stays on this device.
 */

import type { JobId } from "./jobs";

export type StepKind =
  /** Talk to someone (they say `say`). */
  | "talk"
  /** Do this villager's job until it's paid. */
  | "job"
  /** Finish this place's "find what was lost" quest. */
  | "quest"
  /** Pick up the lamp where it fell. */
  | "lamp"
  /** Buy flowers at the flower shop and give them to someone. */
  | "flowers"
  /** Drive the car (or the moon buggy) a little way. */
  | "drive"
  /** Collect every star on a Sky Island and jump in its portal. */
  | "clear";

export interface StoryStep {
  kind: StepKind;
  /** The line at the top of the screen while this is the thing to do. */
  text: string;
  /** talk: who to talk to. job / quest: who gives it (the marker points at them until it starts). */
  who?: string;
  /** talk: what they say (the story moves on as they say it). */
  say?: string;
  job?: JobId;
  quest?: string;
  /** lamp: x, z, and a height to look down from (high for a roof). "portal": beside this island's portal. */
  at?: [number, number, number] | "portal";
  /** flowers: the shop's sign. */
  shop?: string;
  /** drive: how far, in metres. */
  dist?: number;
  /** Far away across the water: point to the sailboat first. */
  via?: "boat";
  /** A message when it's done. */
  done?: string;
}

export interface Chapter {
  id: string;
  n: number;
  /** The level it happens in ("Sky Islands": any of the sky islands). */
  place: string;
  icon: string;
  title: string;
  /** Big emoji across the top of its card. */
  art: string;
  intro: string[];
  verse: { text: string; ref: string };
  /** The lamp's name, for its card ("the Lamp of Kindness"). */
  lamp: string;
  outro: string[];
  /** The card's button. */
  go?: string;
  steps: StoryStep[];
}

export const SKY = "Sky Islands";
export const LAMPS = 9;

export const STORY: Chapter[] = [
  {
    id: "island", n: 1, place: "Adventure Island", icon: "🏝️",
    title: "The Night of the Big Storm", art: "🌩️ 🗼 🏝️",
    intro: [
      "Last night a big storm blew over Adventure Island.",
      "The wind was so strong that it blew the nine lamps right out of the Lighthouse! They flew away through the travel gates, to places all over the world, and even to long, long ago.",
      "Now the Lighthouse is dark, and the boats can't find their way home at night.",
      "Keeper Kai needs a helper to find the lamps. Will you help?",
    ],
    verse: { text: "Ye are the light of the world.", ref: "Matthew 5:14" },
    lamp: "the Lamp of Helping",
    outro: [
      "Keeper Kai put the lamp back in the Lighthouse, and it shines again!",
      "Eight lamps are still lost. Walk into the 🧭 travel gate and say a Bible verse to open the way to new places.",
    ],
    go: "✨ I'll help!",
    steps: [
      {
        kind: "talk", who: "Captain Coral", text: "Talk to Captain Coral by the dock",
        say: "Ahoy! What a storm! I saw one of the lamps fall into the hills by Shepherd Sam's field. Poor Sam lost his lambs in the storm too. Go and help him, and he'll show you where it landed!",
      },
      {
        kind: "quest", quest: "lambs", who: "Shepherd Sam", text: "Help Shepherd Sam find his lost lambs",
        done: "🐑 Sam says: \"I saw the lamp land on top of Lookout Hill!\"",
      },
      { kind: "lamp", at: [-9.4, -32, 6], text: "Find the lamp on top of Lookout Hill" },
      {
        kind: "talk", who: "Keeper Kai", via: "boat", text: "Sail to the Lighthouse and give the lamp to Keeper Kai",
        say: "You found one! Let me put it back in its place... There! Can you see it shine? Eight more lamps are out there. The 🧭 travel gate will take you to them. God bless you, helper!",
      },
    ],
  },
  {
    id: "city", n: 2, place: "Sunshine City", icon: "🏙️",
    title: "The Lamp in the City", art: "🏙️ 🐱 💐",
    intro: [
      "The storm blew a lamp all the way to Sunshine City! It bounced across the rooftops, and lots of people saw it.",
      "But everyone is busy with storm trouble. Granny Whiskers can't find her kittens!",
      "Mayor Marigold is by the bus stop. She'll know what to do.",
    ],
    verse: { text: "And be ye kind one to another.", ref: "Ephesians 4:32" },
    lamp: "the Lamp of Kindness",
    outro: [
      "Granny Whiskers has her kittens back, and someone in the city is smiling because of you.",
      "The lamp flew home to the Lighthouse. Kindness makes a light shine!",
    ],
    steps: [
      {
        kind: "talk", who: "Mayor Marigold", text: "Talk to Mayor Marigold by the bus stop",
        say: "Hello, helper! The lamp landed way up on top of Sunshine Tower. But first, could you help Granny Whiskers? Her kittens ran off in the storm, and she's so worried.",
      },
      {
        kind: "quest", quest: "kittens", who: "Granny Whiskers", text: "Help Granny Whiskers find her kittens",
        done: "🐱 Granny Whiskers says: \"Thank you, dear! Now go and cheer someone up. The storm made lots of people sad.\"",
      },
      {
        kind: "flowers", shop: "💐 Flowers", text: "Buy flowers and give them to someone sad",
        done: "💐 That made their day! Now, up to the top of Sunshine Tower for the lamp!",
      },
      { kind: "lamp", at: [21.5, -21.5, 46], text: "Bounce up to the top of Sunshine Tower and find the lamp" },
    ],
  },
  {
    id: "moon", n: 3, place: "Moon Base", icon: "🌙",
    title: "The Lamp on the Moon", art: "🌙 🚀 👽",
    intro: [
      "Whoosh! One lamp flew so high that it landed on the Moon!",
      "Zib and Blorp live at the Moon Base. They're friendly, and they love shiny things.",
      "Jump high, little astronaut. On the Moon, everything is floaty!",
    ],
    verse: { text: "When I consider thy heavens, the work of thy fingers, the moon and the stars, which thou hast ordained;", ref: "Psalm 8:3" },
    lamp: "the Lamp of Wonder",
    outro: [
      "From the top of the floating rocks you can see the Earth, round and blue. God made it all, and He made you too!",
      "The lamp zoomed all the way home to the Lighthouse.",
    ],
    steps: [
      {
        kind: "talk", who: "Zib", text: "Talk to Zib by the rocket",
        say: "Greetings, Earth kid! A lamp? Zib saw it zoom past! It's on the highest floating rock. But the storm knocked out the moon base lights, and Blorp needs crystals to fix them. Can you help?",
      },
      { kind: "job", job: "moon", who: "Blorp", text: "Help Blorp find shiny moon crystals" },
      {
        kind: "drive", dist: 25, text: "Take a spin in the moon buggy",
        done: "🚙 Wheee! From the buggy you can see the lamp shining on the highest floating rock!",
      },
      { kind: "lamp", at: [-1.2, -34.6, 16], text: "Moon-jump up the floating rocks to the lamp" },
    ],
  },
  {
    id: "ark", n: 4, place: "Noah's Ark", icon: "🌈",
    title: "The Lamp and the Rainbow", art: "🌈 🚢 🕊️",
    intro: [
      "The travel gate has taken you to long, long ago, to Noah and his family!",
      "God told Noah to build a big boat, called an ark, and to bring two of every animal on board.",
      "Noah's family found something shining in the grass. Could it be a lamp?",
    ],
    verse: { text: "I do set my bow in the cloud, and it shall be for a token of a covenant between me and the earth.", ref: "Genesis 9:13" },
    lamp: "the Lamp of Promise",
    outro: [
      "The animals are safe, the doves came home, and a rainbow shines in the sky.",
      "God always keeps His promises. The lamp flew home to the Lighthouse!",
    ],
    steps: [
      {
        kind: "talk", who: "Noah", text: "Talk to Noah by the ark",
        say: "Welcome, friend! Yes, my son Ham found a little lamp, and he hung it up on the ark's deck to keep it safe. Will you help me bring the animals in first? Talk to me again when you're ready!",
      },
      { kind: "job", job: "ark", who: "Noah", text: "Help Noah fill the ark, two by two" },
      { kind: "quest", quest: "doves", who: "Shem", text: "Help Shem find his doves" },
      { kind: "lamp", at: [4.2, -28.2, 6.5], text: "Bounce up onto the ark's deck and find the lamp" },
    ],
  },
  {
    id: "jonah", n: 5, place: "Jonah and the Big Fish", icon: "🐋",
    title: "The Lamp and the Big Fish", art: "🐋 ⛵ 🏛️",
    intro: [
      "Long ago, God asked Jonah to take a message to the big city of Nineveh. Jonah ran away, but God gave him a second chance.",
      "Now Jonah is ready to go, and he needs a sailor to help him!",
      "And look: something is shining far out at sea...",
    ],
    verse: { text: "Thou art a gracious God, and merciful, slow to anger, and of great kindness.", ref: "Jonah 4:2" },
    lamp: "the Lamp of Second Chances",
    outro: [
      "The people of Nineveh said sorry, and God forgave them.",
      "God gives a second chance to everyone who turns to Him. The lamp flew home to the Lighthouse!",
    ],
    steps: [
      {
        kind: "talk", who: "Jonah", text: "Talk to Jonah by the dock",
        say: "God has given me a second chance, and this time I will obey! Will you sail me to Nineveh? On the way we'll pass the big fish. I saw something shiny on its back! Talk to me again and we'll go.",
      },
      { kind: "job", job: "jonah", who: "Jonah", text: "Sail Jonah to Nineveh with God's message" },
      {
        kind: "talk", who: "King of Nineveh", text: "Talk to the King of Nineveh in his palace",
        say: "God forgave us when we were sorry. He is so kind! The shining thing? We saw it too: it's on the big fish's back. Bounce up from the spring by its tail!",
      },
      { kind: "lamp", at: [0, 56, 9], via: "boat", text: "Sail to the big fish, bounce onto its back and get the lamp" },
    ],
  },
  {
    id: "david", n: 6, place: "David and Goliath", icon: "🪨",
    title: "The Lamp of Courage", art: "🪨 🐑 👑",
    intro: [
      "Long ago, a giant named Goliath shouted at God's people every day, and everyone was afraid of him.",
      "But a young shepherd boy named David trusted God.",
      "David's father, Jesse, is waiting for you by the sheep.",
    ],
    verse: { text: "Be strong and of a good courage; be not afraid... for the LORD thy God is with thee.", ref: "Joshua 1:9" },
    lamp: "the Lamp of Courage",
    outro: [
      "David wasn't big or strong, but he trusted God, and God helped him win.",
      "You can be brave too, because God is with you. The lamp flew home to the Lighthouse!",
    ],
    steps: [
      {
        kind: "talk", who: "Jesse", text: "Talk to Jesse by the sheep",
        say: "Shalom! Will you take this bread and cheese to my sons at the army camp? My eldest, Eliab, is there. And my youngest, David, has gone to see them too.",
      },
      {
        kind: "talk", who: "Eliab", text: "Take the bread and cheese to Eliab at the camp",
        say: "Bread and cheese from Father? Thank you! Have you seen my little brother David? He says he will fight the giant! He's down by the brook.",
      },
      { kind: "job", job: "david", who: "David", text: "Help David pick five smooth stones" },
      {
        kind: "talk", who: "King Saul", text: "Visit King Saul on the hill",
        say: "God gave David the victory! This lamp shone in my tent all night. Take it, brave helper, and may God be with you!",
      },
    ],
  },
  {
    id: "resort", n: 7, place: "Paradise Resort", icon: "🏖️",
    title: "The Lamp at the Resort", art: "🏖️ 🏨 🪙",
    intro: [
      "Sunshine, palm trees and a big pool! But the storm made a mess at Paradise Resort.",
      "Litter is all over the beach, and Grandma Ruth has lost her silver coins.",
      "Manager Mia is at the hotel. She saw where the lamp landed!",
    ],
    verse: { text: "Rejoice with me; for I have found the piece which I had lost.", ref: "Luke 15:9" },
    lamp: "the Lamp of Joy",
    outro: [
      "The beach is clean, and Grandma Ruth found her coins! She called all her friends to say: rejoice with me!",
      "Jesus said heaven is full of joy like that whenever someone lost comes home to God. The lamp flew home to the Lighthouse!",
    ],
    steps: [
      {
        kind: "talk", who: "Manager Mia", text: "Talk to Manager Mia at the hotel",
        say: "Thank goodness you're here! The storm blew litter all over our beach, and Grandma Ruth has lost her coins. Oh, and a lamp landed on the hotel roof!",
      },
      { kind: "job", job: "clean", who: "Lifeguard Leo", text: "Help Lifeguard Leo clean up the beach" },
      { kind: "quest", quest: "coins", who: "Grandma Ruth", text: "Help Grandma Ruth find her silver coins" },
      { kind: "lamp", at: [-3, -31, 26], text: "Bounce up to the hotel roof and get the lamp" },
    ],
  },
  {
    id: "sky", n: 8, place: SKY, icon: "⛅",
    title: "The Lamp in the Clouds", art: "⛅ 🌈 ⭐",
    intro: [
      "One lamp blew higher than all the others, right up into the Sky Islands!",
      "Collect every ★ on an island to open its portal. Keep going, island after island, and you'll find the lamp.",
      "Don't give up. You can do it!",
    ],
    verse: { text: "They shall mount up with wings as eagles; they shall run, and not be weary.", ref: "Isaiah 40:31" },
    lamp: "the Lamp of Never Giving Up",
    outro: [
      "You kept going, island after island, and you found it!",
      "When things are hard, God gives us strength to keep going. The lamp flew home to the Lighthouse!",
    ],
    steps: [
      { kind: "clear", text: "Collect every ★ and jump in the portal" },
      { kind: "clear", text: "Clear one more Sky Island", done: "✨ Look! Something is shining by the next portal..." },
      { kind: "lamp", at: "portal", text: "The lamp is by this island's portal. Go and get it!" },
    ],
  },
  {
    id: "bethlehem", n: 9, place: "Bethlehem", icon: "⭐",
    title: "The Brightest Light", art: "⭐ 🐑 👑",
    intro: [
      "It's night in the little town of Bethlehem, long, long ago.",
      "Something wonderful has happened: a baby has been born, and a bright new star is shining in the sky.",
      "The shepherds on the hill have news. Go and hear it!",
    ],
    verse: { text: "I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.", ref: "John 8:12" },
    lamp: "the Lamp of the Star",
    outro: [
      "Jesus is the Light of the World. When we follow Him, His light shines through us, like stars in the night!",
      "The lamp flew home to the Lighthouse.",
    ],
    steps: [
      {
        kind: "talk", who: "Shepherd Eli", text: "Talk to the shepherds on the hill",
        say: "An angel came to us tonight with good news of great joy! A Saviour is born in Bethlehem! The Wise Men have come to see Him too, but they've lost their gifts. Will you help them?",
      },
      { kind: "quest", quest: "gifts", who: "Wise Man Caspar", text: "Help the Wise Men find their gifts" },
      {
        kind: "talk", who: "Mary", text: "Follow the star to the stable and visit baby Jesus",
        say: "This is Jesus. The angel said He would save His people. He is the true Light! Take this lamp, and remember: Jesus is the Light of the World, and you can shine His light too.",
      },
    ],
  },
];

/** When every lamp is home: one last visit to the Lighthouse. */
export const FINALE = {
  place: "Adventure Island",
  who: "Keeper Kai",
  text: "Go home to the Lighthouse and see it shine",
  away: "All 9 lamps are home! Go back to Adventure Island and see the Lighthouse shine",
  say: "Look! All nine lamps are home, and the Lighthouse is shining brighter than ever!",
  art: "🗼 ✨ 🎆",
  title: "The Lighthouse Shines!",
  lines: [
    "All nine lamps are home, and the Lighthouse is shining brighter than ever. Its light reaches right across the sea, and every boat can find its way home.",
    "Keeper Kai says: \"You found every lamp by helping people. That's how God's light shines through us!\"",
    "Thank you, helper. Keep shining!",
  ],
  verse: { text: "Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.", ref: "Matthew 5:16" },
};
