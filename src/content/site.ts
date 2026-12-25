// Text in [[double brackets]] gets a strip of tape behind it (see Tape.tsx).

export const person = {
  name: "Juen Jie Tay",
  email: "tayjuenjie.tjj@gmail.com",
  github: "https://github.com/jjietay",
  linkedin: "https://www.linkedin.com/in/jjietay",
  knowledge: "https://knowledge-space-vault.pages.dev/",
  resumePdf: "/Juen_Jie_Tay_Resume.pdf",
};

export type Project = {
  id: string;
  fig: "vla" | "lidar" | "signals" | "onset" | "clay" | "graph";
  figCaption: string;
  title: string;
  kind: string;
  when: string;
  text: string;
  tags: string[];
  href?: string;
  linkLabel?: string;
  more?: { href: string; label: string }; // a second link, for example the code
};

export const projects: Project[] = [
  {
    id: "P-01",
    fig: "vla",
    figCaption: "One command, two control stacks",
    title: "Modular vs end-to-end VLA",
    kind: "UR5e",
    when: "Aug 2026 – now",
    text: "My NTU final year project compares two ways to control a UR5e: a [[modular OWLv2 and LLM pipeline]] and an [[end-to-end SmolVLA policy]]. One test suite judges both: 5 task tiers, 20 seeded layouts each.",
    tags: ["LeRobot", "SmolVLA", "OWLv2", "Claude API", "RealSense", "UR5e"],
  },
  {
    id: "P-02",
    fig: "lidar",
    figCaption: "2D LiDAR scan of a room",
    title: "Autonomous Robotic Tank",
    kind: "ROS 2",
    when: "Feb – Jun 2026",
    text: "A tracked robot with a 2D LiDAR, an IMU and encoders. C++ micro-ROS firmware on a Pico W drives the tracks; a [[30 Hz EKF]] and Nav2 on a Raspberry Pi 4 replan round obstacles at 2 Hz.",
    tags: ["ROS 2", "C++", "SLAM", "Nav2", "Foxglove"],
    href: "https://jjietay.github.io/robotic_tank_project/",
    linkLabel: "Project page",
    more: { href: "https://github.com/jjietay/robotic_tank_project", label: "Code" },
  },
  {
    id: "P-03",
    fig: "signals",
    figCaption: "Three sensors, one decision",
    title: "SENTINEL drone detection",
    kind: "Multimodal",
    when: "2026",
    text: "SENTINEL detects a drone from [[camera, RF and audio]] with a multimodal LLM. Built for IE4422 (Multimodal Large Language Models) at NTU.",
    tags: ["Multimodal LLM", "RF", "Audio", "Vision"],
    href: "https://jjietay.github.io/sentinel-demo/",
    linkLabel: "Demo",
    more: { href: "https://github.com/xena1t/SENTINEL", label: "Code" },
  },
  {
    id: "P-04",
    fig: "onset",
    figCaption: "Where the answer goes wrong",
    title: "Hallucination onset tagger",
    kind: "NLP",
    when: "2026",
    text: "A BiLSTM-CRF reads 20,480 hidden-state values per token of SmolLM2 and tags the [[first wrong token]] in its answer. A group project for EE6405 (Natural Language Processing) at NTU.",
    tags: ["PyTorch", "BiLSTM-CRF", "SmolLM2", "Qwen", "PR-AUC"],
    href: "https://jjietay.github.io/hallucination-onset-demo/",
    linkLabel: "Demo",
    more: { href: "https://github.com/jjietay/hallucination-onset-detection", label: "Code" },
  },
  {
    id: "P-05",
    fig: "clay",
    figCaption: "Script, check, voice, video",
    title: "Clayducation",
    kind: "AI video",
    when: "2026",
    text: "An AI video engine on Claude Code. It makes [[narrated teaching videos]] in a soft 3D clay look with a silent mascot; an agent checks each script before the voice.",
    tags: ["Claude Code", "Agents", "Video"],
    href: "https://jjietay.github.io/clayducation/",
    linkLabel: "Gallery",
    more: { href: "https://github.com/jjietay/clayducation", label: "Code" },
  },
  {
    id: "P-06",
    fig: "graph",
    figCaption: "Linked notes",
    title: "Knowledge Space",
    kind: "Notes",
    when: "Jan 2026 – now",
    text: "My public notes site: [[1096 notes]] in 10 fields, written in Obsidian and published with Quartz on Cloudflare Pages.",
    tags: ["Obsidian", "Quartz", "Cloudflare Pages"],
    href: "https://knowledge-space-vault.pages.dev/",
    linkLabel: "Notes site",
  },
];

export const menlo = {
  role: "Humanoid Robotics Intern",
  org: "Menlo Research, Singapore",
  when: "Dec 2026 – now",
  summary: "Built a [[control stack for a 6-DOF robot arm]] from scratch: 200 Hz CAN loop, inverse kinematics, teleoperation and web UI. Fine-tuned a humanoid walking policy to walk straighter in simulation.",
};

export const experience = {
  role: "Edge AI and Computer Vision Intern",
  org: "ST Engineering, Singapore",
  when: "Jan – Aug 2026",
  figCaption: "RF spectrogram, two bands",
  // the one-row version for the Projects page (two sentences, like every project)
  summary: "Trained CNN, SE-ResNet and Swin-Tiny models to find drones in [[RF spectrograms]]. Built a multithreaded C++ engine for USRP capture and OpenVINO inference at 2.4 and 5.8 GHz.",
  points: [
    "Trained CNN, SE-ResNet and Swin-Tiny models for [[drone detection in RF spectrograms]]; SE-ResNet-18 won on speed and accuracy.",
    "Built a multithreaded C++ engine for USRP capture and OpenVINO inference at [[2.4 and 5.8 GHz]].",
    "Wrote a C++ PID gain controller that holds the noise floor steady.",
    "Made a PySide6 tool to record, replay and view SDR captures.",
  ],
};

export const street = [
  { src: "/photos/street/neon.webp", title: "First time shooting at night" },
  { src: "/photos/street/walker.webp", title: "Walker" },
  { src: "/photos/street/lanterns.webp", title: "Lanterns" },
  { src: "/photos/street/cat.webp", title: "Cat" },
  { src: "/photos/street/stairs.webp", title: "Stairs" },
  { src: "/photos/street/barrage.webp", title: "Marina Barrage" },
  { src: "/photos/street/settle.webp", title: "Settle down" },
  { src: "/photos/street/autofocus.webp", title: "Kudos to the bad auto focus" },
  { src: "/photos/street/baby.webp", title: "At Marina Barrage" },
  { src: "/photos/street/shop.webp", title: "In the shop" },
  { src: "/photos/street/marina-family.webp", title: "Marina barrage shots!" },
  { src: "/photos/street/main-character.webp", title: "Main character vibe check" },
  { src: "/photos/street/reflection.webp", title: "Somehow the reflection is pretty clean" },
];
