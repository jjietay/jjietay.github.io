// The part cards of the exploded tank (P-02): point at a part (mouse) or tap it (touch) to open its card. Facts from robotic_tank_project
// (firmware/pico_w config.hpp, docs/firmware, docs/software). Keys are the part groups of three/Tank.tsx.
// Text in `backticks` is code (topics, node names, pins): the card shows it as a code label.
export type Part = { title: string; kind: string; text: string; facts: string[] };

const P: Record<string, Part> = {
  lidar: {
    title: "YDLIDAR X3 Pro", kind: "2D LiDAR",
    text: "It turns at 7 Hz and measures the distance all round the tank. The Pi publishes the scans on `/scan`. SLAM Toolbox builds the map from them, and Nav2 plans round what they show.",
    facts: ["`/scan` at 7 Hz", "USB to the Raspberry Pi"],
  },
  pico: {
    title: "Pico W", kind: "Microcontroller, micro-ROS",
    text: "The Pico W does the real-time work. C++ firmware drives both tracks, counts the encoder pulses and reads the four ultrasonic sensors. It talks to ROS 2 on the Pi over micro-ROS.",
    facts: ["PID speed control per track: `KP 0.4`, `KI 0.2`, `KD 0.02`", "Watchdog: stops 0.5 s after the last `/cmd_vel`", "Breadboard wiring to `GP0` to `GP21`"],
  },
  posts: {
    title: "Standoffs", kind: "Structure",
    text: "Four round standoffs hold the top level above the 3D-printed chassis, so the electronics have two levels.",
    facts: ["Top level: LiDAR + Pico W", "Bottom level: Pi, driver, battery"],
  },
  pi: {
    title: "Raspberry Pi 4", kind: "Computer, ROS 2",
    text: "The Pi runs ROS 2: the LiDAR driver, the BNO085 IMU node, odometry, an EKF that fuses the encoders and the IMU, SLAM Toolbox and Nav2. `twist_mux` picks teleop or Nav2 and sends `/cmd_vel` to the Pico W.",
    facts: ["EKF (`robot_localization`) at 30 Hz", "Replans round obstacles at 2 Hz"],
  },
  mdd: {
    title: "Cytron MDD10A", kind: "Dual motor driver",
    text: "One channel for each track. Each channel takes a direction pin and a PWM pin from the Pico W. The firmware pushes a small command up to a minimum duty, so the track still turns.",
    facts: ["Left: `DIR GP2`, `PWM GP9`", "Right: `DIR GP0`, `PWM GP8`", "Minimum duty `0.15`"],
  },
  power: {
    title: "4S 18650 pack and power bank", kind: "Power",
    text: "Four 18650 cells in a holder give about 15.8 V to the motor driver. A separate power bank supplies the Raspberry Pi over USB.",
    facts: ["4 × 18650 cells in series", "Power bank for the Pi"],
  },
  camera: {
    title: "OV9732 camera", kind: "Camera",
    text: "A small camera at the front of the chassis, looking where the tank drives.",
    facts: ["Front of the chassis"],
  },
  us: {
    title: "HC-SR04 ultrasonic sensor", kind: "Distance, e-stop",
    text: "There are four: front, back, left and right. Each one sends a burst of sound and times the echo: `d = t × v / 2`, where `t` is the echo time and `v` the speed of sound. The front and back sensors stop the tank when something is closer than 0.15 m.",
    facts: ["Front: `GP10`, `GP11`. Back: `GP14`, `GP15`", "Left: `GP6`, `GP7`. Right: `GP12`, `GP13`", "Stop distance 0.15 m"],
  },
  shell: {
    title: "3D-printed chassis", kind: "My own design",
    text: "The lower hull that I designed and printed. It holds the motors in their casings, the motor driver, the battery and the Pi.",
    facts: ["Designed and printed by me", "Two levels of electronics"],
  },
  track: {
    title: "Tracks, skid steer", kind: "Drive",
    text: "Each side has a sprocket and an idler. The tank turns by running its two tracks at different speeds, so it can turn on the spot.",
    facts: ["Wheel diameter 42.3 mm", "Wheel base 135 mm", "Top speed 0.175 m/s"],
  },
  motor: {
    title: "JGB37-520 motor with Hall encoder", kind: "Motor",
    text: "A 12 V geared motor with a quadrature Hall encoder. The Pico W counts the A and B edges in interrupts, so it knows how far and which way each track turned.",
    facts: ["Gear ratio 131 : 1, 60 rpm", "11 pulses per motor turn", "Encoders: left `GP20`, `GP21`; right `GP18`, `GP19`"],
  },
};

const ALIAS: Record<string, string> = { us_front: "us", us_back: "us", us_left: "us", us_right: "us", track_l: "track", track_r: "track", motor_l: "motor", motor_r: "motor" };
export const partFor = (key: string): Part | null => P[ALIAS[key] ?? key] ?? null;
