import type { GuideRow } from './types'

/** [main muscles, helpers, cues, mistakes]: muscles separated by spaces, the rest by "|". */
export const coreGuides: Record<string, GuideRow> = {
  // ---------------------------------------------------------------- Abs
  plank: [
    'abs',
    'obliques shoulders glutes',
    'Rest on your forearms with your elbows under your shoulders|Keep a straight line from head to heels|Squeeze your glutes and stomach|Breathe steadily for the whole hold',
    'Letting your hips sag|Holding your breath',
  ],
  'hanging-leg-raise': [
    'abs hip-flexors',
    'obliques forearms',
    'Hang from the bar with your shoulders pulled down|Raise your legs and curl your hips up|Go as high as you can without swinging|Lower slowly',
    'Swinging to get your legs up|Lifting only from the hips and never curling up',
  ],
  'cable-crunch': [
    'abs',
    'obliques',
    'Kneel below a high pulley with the rope beside your head|Keep your hips still|Curl your ribs toward your hips|Return slowly until your stomach is stretched',
    'Sitting back on your heels to move the weight|Pulling with your arms',
  ],
  'ab-wheel': [
    'abs',
    'obliques lats shoulders',
    'Kneel on something soft with the wheel under your shoulders|Tighten your stomach and tuck your hips|Roll forward only as far as your back stays flat|Pull back using your stomach',
    'Letting your lower back sag|Rolling too far too soon',
  ],
  'russian-twist': [
    'obliques',
    'abs hip-flexors',
    'Sit with your knees bent and lean back slightly|Keep your chest up|Turn your shoulders from side to side|Move slowly and with control',
    'Moving only your arms|Rounding your back',
  ],
  'pallof-press': [
    'obliques abs',
    'glutes shoulders',
    'Stand side-on to a cable at chest height|Hold the handle at your chest with both hands|Press straight out and hold for a moment|Bring it back without letting your body turn',
    'Letting the cable twist you|Standing with your feet too close together',
  ],
  'dead-bug': [
    'abs',
    'obliques hip-flexors',
    'Lie on your back with your arms up and knees over your hips|Press your lower back into the floor|Lower one arm and the opposite leg|Return and switch sides',
    'Letting your lower back lift off the floor|Rushing through the reps',
  ],
  crunch: [
    'abs',
    'obliques',
    'Lie on your back with your knees bent|Curl your shoulders up toward your hips|Pause at the top|Lower slowly',
    'Pulling on your neck|Sitting all the way up',
  ],
  'machine-crunch': [
    'abs',
    'obliques',
    'Set the seat so the pads sit on your upper chest or shoulders|Curl your ribs toward your hips|Pause at the bottom|Return slowly',
    'Pulling with your arms|Bending from your hips with a straight back',
  ],
  'bicycle-crunch': [
    'abs obliques',
    'hip-flexors',
    'Lie on your back with your hands beside your head|Bring one knee in as you turn the opposite shoulder toward it|Straighten the other leg|Switch sides slowly',
    'Pulling your head forward|Pedalling fast without turning your body',
  ],
  'reverse-crunch': [
    'abs',
    'hip-flexors obliques',
    'Lie on your back with your knees bent over your hips|Curl your hips off the floor toward your chest|Pause for a moment|Lower slowly',
    'Swinging your legs|Dropping your hips to the floor',
  ],
  'lying-leg-raise': [
    'abs hip-flexors',
    'obliques',
    'Lie on your back with your hands beside your hips|Press your lower back into the floor|Raise your legs until they point up|Lower only as far as your back stays down',
    'Letting your back arch|Dropping your legs fast',
  ],
  'hanging-knee-raise': [
    'abs hip-flexors',
    'obliques forearms',
    'Hang from the bar with your shoulders pulled down|Bring your knees up toward your chest|Curl your hips up at the top|Lower slowly',
    'Swinging between reps|Stopping when your thighs are level',
  ],
  'side-plank': [
    'obliques',
    'abs glutes shoulders',
    'Lie on your side with your elbow under your shoulder|Lift your hips until your body is straight|Keep your top shoulder over the bottom one|Breathe steadily, then switch sides',
    'Letting your hips drop|Rolling forward',
  ],
  'cable-woodchop': [
    'obliques',
    'abs shoulders glutes',
    'Set the pulley high and stand side-on to it|Hold the handle with both hands, arms almost straight|Pull down across your body toward the opposite hip|Turn through your hips and return slowly',
    'Pulling only with your arms|Keeping your back foot stuck: let it turn',
  ],
  'suitcase-carry': [
    'obliques forearms',
    'abs traps glutes',
    'Pick up one kettlebell with a flat back|Stand tall and level|Walk with short, steady steps without leaning|Switch hands and repeat',
    'Leaning away from the weight|Letting it bump your leg',
  ],
  'turkish-get-up': [
    'abs shoulders',
    'obliques glutes quads',
    'Lie down and press the kettlebell up with one arm, that knee bent|Roll to your elbow, then your hand, looking at the weight|Lift your hips and sweep your leg back to kneel|Stand up, then go back down one step at a time',
    'Rushing the steps: learn them without weight|Bending the arm that holds the weight',
  ],

  // ---------------------------------------------------------------- Cardio
  'rower-sprint': [
    'quads lats',
    'hamstrings glutes mid-back biceps',
    'Set the damper around 4–6 and strap your feet in|Push hard with your legs first|Lean back slightly, then pull the handle to your lower ribs|Slide forward a little slower than you pushed',
    'Pulling with your arms before your legs|Rounding your back when you get tired',
  ],
  'rower-steady': [
    'quads lats',
    'hamstrings glutes mid-back biceps',
    'Keep a pace at which you could still talk in short sentences|Push with your legs, then lean, then pull|Reverse it on the way back: arms, body, legs|Aim for about 20–24 strokes a minute',
    'Rushing forward on the slide|Gripping the handle too hard',
  ],
  stairmaster: [
    'glutes quads',
    'hamstrings calves',
    'Stand tall with your whole foot on each step|Rest your fingers lightly on the rails for balance|Push through your heel|Choose a speed you can keep for the whole time',
    'Leaning your weight on the rails|Taking tiny steps on your toes',
  ],
  'incline-walk': [
    'glutes calves',
    'hamstrings quads',
    'Set the slope first, then a comfortable speed|Walk tall with long, steady steps|Swing your arms|Lower the slope if you need to hold on',
    'Hanging on to the rails|Leaning far forward from your waist',
  ],
  'db-thruster': [
    'quads shoulders',
    'glutes triceps abs',
    'Hold the dumbbells at your shoulders|Squat until your thighs are about level with the floor|Stand up fast and use that push to press overhead|Lower to your shoulders as you squat again',
    'Pressing before your legs are straight|Letting your heels lift',
  ],
  'mountain-climber': [
    'abs hip-flexors',
    'shoulders obliques quads',
    'Start in a push-up position with your hands under your shoulders|Bring one knee toward your chest|Switch legs quickly|Keep your hips level',
    'Bouncing your hips up and down|Letting your shoulders drift behind your hands',
  ],
  'db-swing': [
    'glutes hamstrings',
    'lower-back shoulders abs',
    'Hold one dumbbell firmly by its end with both hands|Push your hips back and let it swing between your legs|Snap your hips forward to swing it to chest height|Let it fall and push your hips back again',
    'Squatting the weight up|Lifting it with your arms',
  ],
  'kb-swing': [
    'glutes hamstrings',
    'lower-back shoulders abs',
    'Start with the kettlebell a step in front of you, back flat|Pull it back between your legs|Snap your hips forward so it floats to chest height|Let it fall and push your hips back again',
    'Squatting instead of pushing your hips back|Leaning back at the top',
  ],
  'treadmill-run': [
    'quads calves',
    'hamstrings glutes hip-flexors',
    'Warm up with a few minutes of walking|Run tall with short, quick steps|Land with your foot under your body|Slow down for a few minutes at the end',
    'Overstriding and landing hard on your heel|Holding the rails',
  ],
  'bike-steady': [
    'quads',
    'glutes hamstrings calves',
    'Set the seat so your knee is slightly bent at the bottom|Keep your shoulders relaxed|Pedal at a pace at which you could still talk|Aim for about 70–90 turns a minute',
    'Setting the seat too low, which strains your knees|Rocking your hips side to side',
  ],
  elliptical: [
    'quads glutes',
    'hamstrings calves lats',
    'Stand tall with your whole foot on the pedals|Push and pull the handles as you step|Keep a steady pace|Add resistance before you add speed',
    'Leaning on the handles|Letting the machine carry you with no resistance',
  ],
  'bike-sprint': [
    'quads glutes',
    'hamstrings calves',
    'Warm up for at least five minutes|Add enough resistance that you don’t bounce|Pedal as hard as you can for the set time|Pedal gently until you recover',
    'Starting cold|Bouncing on the seat with too little resistance',
  ],
  'jump-rope': [
    'calves',
    'quads shoulders forearms',
    'Keep your elbows close to your sides|Turn the rope with your wrists|Jump only a few centimetres high|Land softly on the balls of your feet',
    'Jumping too high|Swinging the rope with your whole arms',
  ],
  burpee: [
    'quads chest',
    'shoulders triceps abs glutes',
    'Squat down and put your hands on the floor|Step or jump your feet back into a push-up position|Lower your chest, then push up|Bring your feet in and jump up',
    'Letting your hips sag when you jump back|Landing with stiff knees',
  ],

  // ---------------------------------------------------------------- Mobility
  'worlds-greatest-stretch': [
    'hip-flexors hamstrings',
    'glutes adductors mid-back',
    'Step into a long lunge with your back leg straight|Put both hands inside your front foot|Turn and reach one arm up to the ceiling|Come back, straighten your front leg for a moment and switch sides',
    'Rushing through the positions|Letting your back knee collapse',
  ],
  'hip-90-90': [
    'glutes',
    'adductors hip-flexors',
    'Sit with both knees bent at 90°, one in front and one to the side|Sit as tall as you can|Turn your knees to the other side, feet staying in place|Put your hands behind you if you need support',
    'Forcing your knees to the floor|Slumping your back',
  ],
  'thoracic-rotation': [
    'mid-back',
    'obliques shoulders',
    'Start on your hands and knees|Put one hand behind your head|Turn your elbow down toward the other arm, then up to the ceiling|Follow your elbow with your eyes',
    'Turning from your lower back and hips|Moving too fast',
  ],
  'couch-stretch': [
    'hip-flexors quads',
    '',
    'Kneel with your back shin up against a wall or sofa|Put your other foot flat in front|Squeeze the glute of your back leg|Lift your chest slowly until you feel a stretch in front of your hip',
    'Arching your lower back instead of moving your hip|Pushing into sharp knee pain',
  ],
  'deep-squat-hold': [
    'adductors glutes',
    'calves quads',
    'Stand a little wider than your hips, toes slightly out|Sit as deep as you can with your heels down|Push your knees out gently with your elbows|Breathe slowly; hold on to something if you need to',
    'Letting your heels lift: raise them on a plate instead|Collapsing your chest',
  ],
  'dead-hang': [
    'forearms lats',
    'shoulders',
    'Grip the bar at shoulder width|Let your arms go straight|Relax your body and breathe slowly|Keep your feet on a box if a full hang is too hard',
    'Dropping off the bar suddenly|Holding your breath',
  ],
  'cat-cow': [
    'lower-back',
    'abs mid-back',
    'Start on your hands and knees|Breathe out and round your back up|Breathe in, let your stomach drop and lift your chest|Move slowly with your breathing',
    'Moving only your neck|Rushing',
  ],
}
