// Small pure rules, kept apart so they can be tested without a browser.

// Same check as PORTD_IRQHandler in SEH_Project.c: distance to the closer beat.
export const TOLERANCE_MS = 100
export function beatError(sinceBeat, interval) {
  return sinceBeat > interval / 2 ? interval - sinceBeat : sinceBeat
}

// Overlap between two masks: shared pixels over all marked pixels.
export function overlap(a, b) {
  let both = 0, any = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) both++
    if (a[i] || b[i]) any++
  }
  return any ? both / any : 0
}

// Every game is scored out of 100.
export const beatScore = (hits, presses, beats) => Math.round(100 * hits / Math.max(beats, presses)) // extra presses cost points
export const guessScore = (right, rounds) => Math.round(100 * right / rounds)

// The flight: five places, 90 seconds, 20 points a place. Close enough means within 500 metres on the map.
export const FLIGHT_SECONDS = 90, CLOSE = 5
export const reached = (place, x, z) => Math.hypot(place.x - x, place.z - z) < CLOSE

// Made-up adverts. The answers were worked out by Job Radar's own rules (job_level and score_job in app/scoring.py).
export const ADVERTS = [
  { title: 'Data Analyst Intern', place: 'Toronto', text: 'Python and SQL. Four months, paid.', keep: true, why: 'Right level, right place, nothing odd.' },
  { title: 'Junior Data Analyst', place: 'Toronto', text: 'A great first job. Python and Excel.', keep: false, why: '“Junior” is a regular job, not an internship or a new-grad role.' },
  { title: 'Software Engineer, New Grad', place: 'Remote', text: 'Python and React. Open to people living in the United States.', keep: false, why: 'It’s remote, but only inside the US.' },
  { title: 'Data Analyst Intern', place: 'Remote, Canada', text: 'Easy work from home. Buy your own laptop and we pay you back. Message us on Telegram.', keep: false, why: 'Buying equipment first and moving to Telegram are classic scam signs.' },
  { title: 'Risk Analyst Co-op', place: 'Toronto', text: 'SQL, statistics and Excel. Eight months.', keep: true, why: 'A co-op counts, and it’s in Canada.' },
  { title: 'Business Analyst, Graduate Program', place: 'Montreal', text: 'SQL and Tableau. Fluent in French.', keep: false, why: 'It needs fluent French, tucked in at the end.' },
  { title: 'Software Developer Intern', place: 'Remote', text: 'JavaScript and Python. Work from anywhere in the world.', keep: true, why: 'Anywhere in the world includes Canada.' },
  { title: 'Senior Data Analyst', place: 'Toronto', text: 'SQL and Power BI. Recent graduates welcome.', keep: false, why: 'The title says senior, whatever the text says.' },
  { title: 'Software Engineer', place: 'Vancouver', text: 'Java. Made for recent graduates.', keep: true, why: 'The title doesn’t say so, but the text makes it a new-grad role.' },
  { title: 'QA Automation Intern', place: 'Ottawa', text: 'Python testing. French is an asset, not a must.', keep: true, why: 'French only helps here. It isn’t required.' }
]
