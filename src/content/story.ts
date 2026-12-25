// The scroll story. Units: "screens" (one viewport height of scroll). Positions: metres along the bench (x).
// Text panels of the scroll story. Plan: ~/Documents/Personal Projects/site-data/scene-script.md

export type Section = {
  id: string;
  from: number; // screen where the section starts
  to: number; // screen where it ends
  dark?: boolean;
  label?: string; // perception-box label for the placeholder
  meta?: string;
  title?: string;
  text?: string;
  tags?: string[];
};

// the page length comes from the scroll warp (three/warp.ts); this is only the length before it is ready
export const TOTAL_SCREENS = 18;

export const sections: Section[] = [
  { id: "hero", from: 0, to: 1 },
  {
    id: "menlo", from: 1.45, to: 2.3, label: "ASIMOV 1",
    meta: "Experience / Dec 2026 – now", title: "Menlo Research",
    text: "Humanoid robotics intern. I built the control stack for a 6-DOF robot arm from scratch: a 200 Hz CAN loop, inverse kinematics, teleoperation and a web UI. I also train a humanoid walking policy to walk straighter in simulation.",
    tags: ["Python", "CAN", "MuJoCo", "Isaac Lab", "PPO"],
  },
  {
    id: "p01", from: 2.3, to: 4.75, label: "UR5E / RG2 / 0.98",
    meta: "P-01 / UR5e / Aug 2026 – now", title: "Modular vs end-to-end VLA",
    text: "For my NTU final year project, I compare two ways to control a UR5e. One is a modular pipeline with OWLv2 and an LLM planner. The other is an end-to-end SmolVLA policy. Both use the same speech input, robot control, camera and safety checks.",
    tags: ["LeRobot", "SmolVLA", "OWLv2", "Claude API", "RealSense", "UR5e"],
  },
  {
    id: "p02", from: 4.75, to: 7.6, label: "TANK_01 / 0.99",
    meta: "P-02 / ROS 2 / Feb – Jun 2026", title: "Autonomous Robotic Tank",
    text: "A tracked robot with a 2D LiDAR, an IMU and encoders. C++ micro-ROS firmware on a Pico W runs PID speed control with a command watchdog and an ultrasonic e-stop. A 30 Hz EKF fuses the encoders and the IMU. On a Raspberry Pi 4, it replans around obstacles at 2 Hz.",
    tags: ["ROS 2", "C++", "SLAM", "Nav2", "Foxglove"],
  },
  {
    id: "p03", from: 7.95, to: 10.45, dark: true, label: "DRONE / 0.97",
    meta: "P-03 / Multimodal / 2026", title: "SENTINEL",
    text: "SENTINEL detects a drone from camera, RF and audio with a multimodal LLM. I built it for IE4422 (Multimodal Large Language Models) at NTU.",
    tags: ["Multimodal LLM", "RF", "Audio", "Vision"],
  },
  {
    id: "st", from: 10.85, to: 12.85, dark: true, label: "RF 2.4 / 5.8 GHZ",
    meta: "Experience / Jan – Aug 2026", title: "ST\u00a0Engineering",
    text: "Edge AI and computer vision intern. CNN, SE-ResNet and Swin-Tiny models for drone detection in RF spectrograms, and a multithreaded C++ engine for USRP capture and OpenVINO inference across the 2.4 GHz and 5.8 GHz bands.",
    tags: ["C++", "OpenVINO", "USRP", "PyTorch"],
  },
  {
    id: "p06", from: 14.0, to: 16.0, label: "1096 NOTES",
    meta: "P-06 / Notes / Jan 2026 – now", title: "Knowledge Space",
    text: "My public notes site has 1096 notes in 10 fields. I write in Obsidian and publish with Quartz and Cloudflare Pages.",
    tags: ["Obsidian", "Quartz", "Cloudflare Pages"],
  },
  { id: "hub", from: 16.4, to: 99 },
];

// The page scrolls from t = 0 to T.end (the last screen stays in view). ST Engineering is the flat run
// (components/FlatRun.tsx) between SENTINEL and P-06.
// The tank, night, flat run, burst and plan timings live in T in src/three/motion.ts; the camera in SHOTS in src/three/CameraRig.tsx.
// Each section's text fades in over (from - 0.05) .. (from + 0.25) and out over (to - 0.35) .. (to - 0.05) (page.tsx fadePanels).
