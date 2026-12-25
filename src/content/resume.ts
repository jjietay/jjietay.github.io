// Taken from Documents/Work/Resume/Juen_Jie_Tay_Resume.docx.
export const resume = {
  headline: "Robotics, embodied AI and robot control",
  profile: "I am a final-year EEE student at NTU. I graduate in May 2027 and focus on [[embodied AI and robotics]]. My experience includes robot arm control and humanoid locomotion at Menlo Research, a UR5e manipulation final year project, and edge AI at ST Engineering.",
  skills: [
    ["Languages", "Python, C++"],
    ["ML", "PyTorch, Isaac Lab, LeRobot, Hugging Face Transformers, Claude API, faster-whisper, ONNX, OpenVINO"],
    ["Robotics", "ROS 2, Nav2, SLAM Toolbox, robot_localization (EKF), micro-ROS, MuJoCo, Foxglove, UR5e, RealSense"],
    ["Signal processing and tools", "DSP (STFT), USRP SDR, HDF5, Zarr, CMake, Git, Linux, uv, pytest, Sphinx"],
  ],
  experience: [
    {
      title: "Humanoid Robotics Intern",
      org: "Menlo Research, Singapore",
      when: "Dec 2026 – now",
      points: [
        "Built a Python [[control stack for a 6-DOF arm]] from scratch: 200 Hz CAN loop, inverse kinematics, teleoperation and web UI.",
        "Added gravity, friction and torque-ripple compensation, plus hand guiding, for smooth low-speed motion.",
        "Built safety handling for stalls, workspace limits and power loss, with [[more than 250 automated tests]].",
        "Traced a power-on jerk to stale commands in the CAN queue and fixed it.",
        "Fine-tuned a humanoid walking policy with PPO in Isaac Lab, with a new reward that makes it walk straighter in simulation.",
      ],
    },
    {
      title: "Edge AI and Computer Vision Intern",
      org: "ST Engineering, Singapore",
      when: "Jan – Aug 2026",
      points: [
        "Trained and compared CNN, SE-ResNet and Swin-Tiny models for [[drone detection in RF spectrograms]]. Applied multiple instance learning to sub-band views and selected SE-ResNet-18 to balance inference speed and accuracy.",
        "Built a [[multithreaded C++ engine]] for USRP capture and OpenVINO CPU inference across the 2.4 GHz and 5.8 GHz bands. Connected capture and inference threads through a bounded queue.",
        "Developed a C++ PID automatic gain controller with a slew-rate limit and anti-windup that holds the noise floor steady in changing RF conditions, so the model receives a consistent input level. Verified with GoogleTest unit tests.",
        "Created a PySide6 and C++ tool to record, replay, simulate and view SDR captures. Moved the training dataset from HDF5 to chunked Zarr and documented the training pipeline.",
      ],
    },
  ],
  projects: [
    {
      title: "Modular vs End-to-End VLA Models for Embodied Robotic Manipulation",
      org: "LeRobot, SmolVLA, OWLv2, UR5e. NTU Final Year Project",
      when: "Aug 2026 – now",
      points: [
        "Designed a [[UR5e comparison]] between a modular OWLv2 and LLM pipeline and an end-to-end SmolVLA policy. Both use shared speech input, robot control, camera access and safety checks.",
        "Implementing command clarification, motion safety checks and failure tracing for the modular pipeline. Integrated SmolVLA through LeRobot, with [[more than 230 unit tests]] across the project.",
        "Built an evaluation suite of 5 task tiers (pick-and-place, pouring, ambiguity, changing world state and generalisation) with 20 seeded layouts per tier and held-out phrasings, frozen before tuning either pipeline.",
      ],
    },
    {
      title: "SENTINEL: Multimodal LLM for Drone Detection",
      org: "Qwen3-VL, PyTorch, CLAP. NTU team project of six",
      when: "Oct – Nov 2026",
      points: [
        "Designed the fusion architecture for frozen Qwen3-VL. [[Sensor dropout]] raised missing-sensor F1 from 0.64 to 0.84.",
        "Built the inference pipeline for any sensor subset, with 4-bit Qwen3-VL on a laptop GPU.",
        "Tested on two external datasets and found high false-alarm rates at new sites despite 0.96 macro-F1 in-domain.",
      ],
    },
    {
      title: "Autonomous Robotic Tank",
      org: "ROS 2, C++, SLAM, Nav2, Foxglove. Personal project",
      when: "Feb – Jun 2026",
      points: [
        "Built a tracked robot with 2D LiDAR, IMU and encoders. Wrote C++ micro-ROS firmware on a Pico W for PID speed control, a command watchdog and an ultrasonic e-stop.",
        "Fused encoder and IMU data in a 30 Hz EKF. Fixed [[SLAM map drift]] caused by track slip by moving heading to the IMU, calibrating the wheelbase and zeroing IMU heading at boot.",
        "Compared DWB and Regulated Pure Pursuit on a Raspberry Pi 4 and selected RPP after DWB missed its control deadlines. The robot replanned around obstacles at 2 Hz with RPP control at 5 Hz.",
        "Streamed ROS 2 topics to Foxglove over a websocket bridge after Fast DDS and Cyclone DDS discovery over WiFi was unreliable. Documented the build and tests on a public Sphinx site.",
      ],
    },
    {
      title: "Knowledge Space",
      org: "Obsidian, Quartz, Cloudflare Pages. Personal project",
      when: "Jan 2026 – now",
      points: ["Built a public notes site of 1096 notes across 10 fields with Obsidian, Quartz and Cloudflare Pages."],
    },
  ],
  education: {
    title: "Nanyang Technological University, Singapore",
    org: "B.Eng. Electrical and Electronic Engineering",
    when: "May 2027, expected",
    points: [
      "Specialisation: Data Analysis and Machine Learning.",
      "AY2026/27 Semester 1 GPA: 5.00/5.00, on track for Dean’s List AY2026/27.",
      "AI and robotics coursework: Robotics and Automation (A+), Multimodal Large Language Models (A+), Natural Language Processing (A+), Image Processing and Computer Vision (A), Modelling and Control (A), Enhanced Professional Internship (A+).",
    ],
  },
  more: [
    ["Freelance photographer and videographer", "Oct 2024 – Jan 2026. Managed client projects end to end, from sales and requirements to shooting, editing and final delivery."],
    ["Certifications", "Universal Robots e-Series Core Track, Jun 2026. Google Advanced Data Analytics Specialization, Jul 2024."],
    ["Leadership", "Badminton Vice-Captain, NTU Hall 10. Badminton Captain, Yishun Innova Junior College."],
  ],
};
