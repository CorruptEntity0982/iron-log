// [Name, primary muscle group, equipment, optional search terms]
const EXERCISE_CATALOG = [
  ['Barbell Bench Press', 'Chest', 'plates', 'flat bench'],
  ['Incline Barbell Bench Press', 'Chest', 'plates'],
  ['Close Grip Bench Press', 'Triceps', 'plates'],
  ['Smith Machine Bench Press', 'Chest', 'plates'],
  ['Smith Machine Incline Press', 'Chest', 'plates'],
  ['Dumbbell Bench Press', 'Chest', 'dumbbell', 'flat bench'],
  ['Incline Dumbbell Press', 'Chest', 'dumbbell'],
  ['Dumbbell Fly', 'Chest', 'dumbbell'],
  ['Incline Dumbbell Fly', 'Chest', 'dumbbell'],
  ['Cable Chest Fly', 'Chest', 'machine', 'crossover'],
  ['Machine Chest Press', 'Chest', 'machine'],
  ['Pec Deck Fly', 'Chest', 'machine'],
  ['Push-Up', 'Chest', 'kg'],
  ['Chest Dip', 'Chest', 'kg'],

  ['Lat Pulldown', 'Back', 'machine', 'body solid bodysolid lats'],
  ['Wide Grip Cable Lat Pulldown', 'Back', 'machine'],
  ['Underhand Close Grip Cable Lat Pulldown', 'Back', 'machine'],
  ['Neutral Grip Lat Pulldown', 'Back', 'machine'],
  ['Straight Arm Cable Pulldown', 'Back', 'machine', 'pullover'],
  ['Seated Cable Row', 'Back', 'machine'],
  ['Neutral Grip Pin-Loaded Machine Row', 'Back', 'machine'],
  ['Pendlay Row', 'Back', 'plates'],
  ['Barbell Bent-Over Row', 'Back', 'plates'],
  ['Single Arm Elbow-In Dumbbell Row', 'Back', 'dumbbell', 'one arm db row'],
  ['Chest-Supported Dumbbell Row', 'Back', 'dumbbell'],
  ['Dumbbell Pullover', 'Back', 'dumbbell'],
  ['Pull-Up', 'Back', 'kg'],
  ['Chin-Up', 'Back', 'kg'],
  ['Back Extension', 'Back', 'kg'],

  ['Dumbbell Shoulder Press', 'Shoulders', 'dumbbell', 'overhead press'],
  ['Arnold Press', 'Shoulders', 'dumbbell'],
  ['Barbell Overhead Press', 'Shoulders', 'plates'],
  ['Barbell Push Press', 'Shoulders', 'plates'],
  ['Smith Machine Shoulder Press', 'Shoulders', 'plates'],
  ['Neutral Grip Pin-Loaded Machine Shoulder Press', 'Shoulders', 'machine'],
  ['Dumbbell Lateral Raise', 'Shoulders', 'dumbbell'],
  ['Single Arm Cable Lateral Raise', 'Shoulders', 'machine'],
  ['Cable Front Raise', 'Shoulders', 'machine'],
  ['Dumbbell Rear Delt Fly', 'Shoulders', 'dumbbell', 'reverse fly'],
  ['Reverse Pec Deck', 'Shoulders', 'machine'],
  ['Cable Face Pull', 'Shoulders', 'machine'],
  ['Chest-Supported Dumbbell Y-Raise', 'Shoulders', 'dumbbell'],
  ['Dumbbell Shrug', 'Shoulders', 'dumbbell', 'traps'],

  ['Dumbbell Biceps Curl', 'Biceps', 'dumbbell', 'alternating curl'],
  ['Incline Dumbbell Curl', 'Biceps', 'dumbbell'],
  ['Dumbbell Hammer Curl', 'Biceps', 'dumbbell'],
  ['Incline Hammer Curl', 'Biceps', 'dumbbell'],
  ['Single Arm Dumbbell Preacher Curl', 'Biceps', 'dumbbell'],
  ['Dumbbell Concentration Curl', 'Biceps', 'dumbbell'],
  ['EZ Bar Biceps Curl', 'Biceps', 'plates'],
  ['Cable Biceps Curl', 'Biceps', 'machine'],
  ['Cable Rope Hammer Curl', 'Biceps', 'machine'],

  ['Cable Rope Triceps Pushdown', 'Triceps', 'machine'],
  ['Cable V-Bar Triceps Pushdown', 'Triceps', 'machine'],
  ['Cable Straight Bar Pushdown', 'Triceps', 'machine'],
  ['Cable Rope Overhead Triceps Extension', 'Triceps', 'machine'],
  ['Single Arm Cable Triceps Extension', 'Triceps', 'machine'],
  ['Dumbbell Overhead Triceps Extension', 'Triceps', 'dumbbell'],
  ['Dumbbell Triceps Kickback', 'Triceps', 'dumbbell'],
  ['EZ Bar Skull Crusher', 'Triceps', 'plates'],

  ['Barbell Back Squat', 'Quads', 'plates'],
  ['Smith Machine Back Squat', 'Quads', 'plates'],
  ['Dumbbell Goblet Squat', 'Quads', 'dumbbell'],
  ['Dumbbell Bulgarian Split Squat', 'Quads', 'dumbbell'],
  ['Dumbbell Reverse Lunge', 'Quads', 'dumbbell'],
  ['Dumbbell Step-Up', 'Quads', 'dumbbell'],
  ['45° Leg Press', 'Quads', 'plates', 'sled leg press'],
  ['Single Leg Press', 'Quads', 'plates'],
  ['Leg Extension', 'Quads', 'machine'],
  ['Barbell Romanian Deadlift', 'Hamstrings', 'plates', 'rdl'],
  ['Dumbbell Romanian Deadlift', 'Hamstrings', 'dumbbell', 'rdl'],
  ['Dumbbell Single-Leg Romanian Deadlift', 'Hamstrings', 'dumbbell', 'rdl'],
  ['Seated Hamstring Curl', 'Hamstrings', 'machine', 'leg curl'],
  ['Lying Leg Curl', 'Hamstrings', 'machine'],
  ['Sumo Deadlift', 'Glutes', 'plates'],
  ['Conventional Deadlift', 'Glutes', 'plates'],
  ['Barbell Hip Thrust', 'Glutes', 'plates'],
  ['Smith Machine Hip Thrust', 'Glutes', 'plates'],
  ['Dumbbell Glute Bridge', 'Glutes', 'dumbbell'],
  ['Cable Glute Kickback', 'Glutes', 'machine'],
  ['Machine Hip Abduction', 'Glutes', 'machine'],
  ['Machine Hip Adduction', 'Adductors', 'machine', 'inner thigh'],
  ['Dumbbell Standing Calf Raise', 'Calves', 'dumbbell'],
  ['Smith Machine Calf Raise', 'Calves', 'plates'],
  ['Leg Press Calf Raise', 'Calves', 'plates'],
  ['Seated Calf Raise', 'Calves', 'plates'],

  ['Cable Crunch', 'Core', 'machine', 'abs'],
  ['Cable Pallof Press', 'Core', 'machine', 'abs'],
  ['Dumbbell Side Bend', 'Core', 'dumbbell', 'obliques abs'],
  ['Hanging Knee Raise', 'Core', 'kg', 'abs'],
  ['Reverse Crunch', 'Core', 'kg', 'abs'],
  ['Dead Bug', 'Core', 'kg', 'abs'],
  ['Dumbbell Wrist Curl', 'Forearms', 'dumbbell'],
  ['Dumbbell Reverse Wrist Curl', 'Forearms', 'dumbbell'],
  ['EZ Bar Reverse Curl', 'Forearms', 'plates']
];

// Each exercise is followed by sets, minimum reps, maximum reps and rest seconds.
const ROUTINE_CATALOG = [
  ['Push', [
    ['Barbell Bench Press', 3, 6, 10, 150], ['Incline Dumbbell Press', 3, 8, 12, 120],
    ['Dumbbell Shoulder Press', 2, 8, 12, 120], ['Dumbbell Lateral Raise', 3, 12, 20, 75],
    ['Cable Rope Triceps Pushdown', 3, 10, 15, 75]
  ]],
  ['Pull', [
    ['Lat Pulldown', 3, 8, 12, 120], ['Single Arm Elbow-In Dumbbell Row', 3, 8, 12, 120],
    ['Cable Face Pull', 2, 12, 20, 75], ['Incline Dumbbell Curl', 3, 10, 15, 75],
    ['Dumbbell Hammer Curl', 2, 10, 15, 75]
  ]],
  ['Legs', [
    ['Smith Machine Back Squat', 3, 6, 10, 150], ['Dumbbell Romanian Deadlift', 3, 8, 12, 120],
    ['45° Leg Press', 3, 10, 15, 120], ['Seated Hamstring Curl', 2, 10, 15, 90],
    ['Leg Press Calf Raise', 3, 12, 20, 75]
  ]],
  ['Upper Body', [
    ['Incline Dumbbell Press', 3, 8, 12, 120], ['Lat Pulldown', 3, 8, 12, 120],
    ['Chest-Supported Dumbbell Row', 3, 8, 12, 120], ['Dumbbell Lateral Raise', 2, 12, 20, 75],
    ['Dumbbell Biceps Curl', 2, 10, 15, 75], ['Cable Rope Overhead Triceps Extension', 2, 10, 15, 75]
  ]],
  ['Lower Body', [
    ['45° Leg Press', 3, 8, 12, 150], ['Dumbbell Bulgarian Split Squat', 3, 8, 12, 120],
    ['Smith Machine Hip Thrust', 3, 8, 12, 120], ['Seated Hamstring Curl', 3, 10, 15, 90],
    ['Dumbbell Standing Calf Raise', 3, 12, 20, 75], ['Reverse Crunch', 2, 10, 20, 60]
  ]],
  ['Full Body', [
    ['Dumbbell Goblet Squat', 3, 8, 12, 120], ['Dumbbell Bench Press', 3, 8, 12, 120],
    ['Lat Pulldown', 3, 8, 12, 120], ['Dumbbell Romanian Deadlift', 3, 8, 12, 120],
    ['Dumbbell Lateral Raise', 2, 12, 20, 75], ['Dead Bug', 2, 8, 12, 60]
  ]],
  ['Dumbbell Only', [
    ['Dumbbell Reverse Lunge', 3, 8, 12, 120], ['Incline Dumbbell Press', 3, 8, 12, 120],
    ['Single Arm Elbow-In Dumbbell Row', 3, 8, 12, 120], ['Dumbbell Romanian Deadlift', 3, 8, 12, 120],
    ['Dumbbell Shoulder Press', 2, 8, 12, 90], ['Dumbbell Hammer Curl', 2, 10, 15, 75]
  ]],
  ['Arms & Shoulders', [
    ['Dumbbell Shoulder Press', 3, 8, 12, 120], ['Dumbbell Lateral Raise', 3, 12, 20, 75],
    ['Dumbbell Rear Delt Fly', 2, 12, 20, 75], ['EZ Bar Biceps Curl', 3, 8, 12, 90],
    ['Cable Rope Triceps Pushdown', 3, 10, 15, 75], ['Incline Hammer Curl', 2, 10, 15, 75],
    ['Dumbbell Overhead Triceps Extension', 2, 10, 15, 75]
  ]]
];
