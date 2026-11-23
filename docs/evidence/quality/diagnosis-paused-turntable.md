# Diagnosis: the paused turntable kept rendering

A case where the first evidence was not enough to name the cause. Investigated on
23 November 2026 in the build workspace (headless Chrome, SwiftShader software WebGL).

## The symptom

After the review changed the canvas to render on demand while the turntable is paused, a
headless check counted WebGL calls before and after pressing **Pause turntable**. The rate
did not drop. The page made 56 draw calls and 7 clears per second while the car turned, and
exactly the same for at least 18 seconds after the pause. Two screenshots of the car taken 6
seconds apart, both after the pause, differed in 107,429 pixels.

## Why that evidence was not enough

Both measurements show that frames were still being drawn and that the picture changed. They
cannot say why. Four different causes would produce the same two numbers.

1. The frame loop never switched from `always` to `demand`, so the new code was not in effect.
2. The pause reached the store but not the orbit controls, so the car was still auto-rotating.
3. Something in the scene asked for a new frame every frame while nothing moved, and the
   pixel difference came from noise such as the paint's flake texture.
4. The controls' damping was still easing the car to a stop, which asks for a frame each time
   the camera moves.

Causes 1 to 3 are defects; cause 4 is the intended behaviour. Counting frames or comparing
two screenshots does not separate them, so more evidence was needed before changing code.

## The further evidence

| Question | Evidence collected | Result | Rules out |
| --- | --- | --- | --- |
| Can this canvas idle at all in `demand` mode? | The same count under `prefers-reduced-motion`, where the loop starts in `demand` and damping is off | 0 draw calls per second at rest | A general fault in on-demand rendering |
| Did the pause reach the controls? | A temporary debug build exposed the `OrbitControls` object; its `autoRotate` flag was read 3 s after the click | `false` | Cause 2 |
| Is the camera still moving, and how? | The controls' azimuth sampled every 3 s after the pause | 0.8805, 0.8786, 0.8771, 0.8760 rad. Each 3-second step is about 0.77 times the one before | Cause 3, which would leave the angle unchanged |
| Does the decay match damping? | Frame rate from the counts (56 draw calls per frame, 56 per second, so about 1 frame per second) and the damping factor of 0.08, which keeps 0.92 of the motion each frame | 0.92 cubed is 0.78 per 3 frames, matching the 0.77 measured | Confirms cause 4 |
| Does it stop? | Draw calls per second sampled every 3 s for a minute after the pause | Steady until 21 s, then 0 from 24 s on | Cause 1 |

## Conclusion

There was no defect in pausing. OrbitControls damping decays per rendered frame, and it took
about 22 frames for the camera to settle below the controls' change threshold. SwiftShader
renders this scene at about 1 frame per second, so the tail lasted over 20 seconds here. At
60 frames per second the same 22 frames take under 0.4 seconds.

The investigation did find a real cost nearby. A paint change re-rendered the whole scene
component, which rebuilt the environment map and the contact shadow. Measured under reduced
motion, so that damping could not interfere, a paint change took 149 draw calls before moving
the paint and turntable state into small leaf components and 56 after, which is one frame.

## Still to check on the demo laptop

Record a DevTools Performance trace on the home page, press **Pause turntable** during the
recording, and confirm the Frames track stops within about a second. That is the only way to
see the real GPU's frame rate, which this workspace does not have.
