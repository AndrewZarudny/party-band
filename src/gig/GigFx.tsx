// Christmas effects for the Gig tab: falling snow and a string of twinkling lights. Pure CSS: every
// animation moves a layer (transform) or fades it (opacity), which the browser's compositor does on the GPU,
// so the main thread and the audio never feel it. Nothing runs when the effects are off.

const BULBS = 28
const COLORS = ['#e2483d', '#f2c14e', '#3fae6a', '#5b9cf0', '#f08bd0']

export function GigFx() {
  return (
    <>
      {/* Four rows over each other, each lighting every fourth bulb: four animations in all, not one per bulb. */}
      <div className="gig-lights" aria-hidden="true">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className={`gig-lights-row r${row}`}>
            {Array.from({ length: BULBS }, (_, i) => (
              <span
                key={i}
                className={`gig-bulb ${i % 4 === row ? '' : 'off'}`}
                style={{
                  // Hang along a gentle sag between three hooks.
                  transform: `translateY(${Math.round(Math.sin(((i % 14) / 14) * Math.PI) * 10)}px)`,
                  ['--bulb' as string]: COLORS[i % COLORS.length],
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="gig-snow" aria-hidden="true">
        <div className="gig-snow-layer l1" />
        <div className="gig-snow-layer l2" />
        <div className="gig-snow-layer l3" />
      </div>
    </>
  )
}
