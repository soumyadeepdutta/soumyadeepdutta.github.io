import { useEffect, useRef, useState } from 'react'
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  stagger,
} from 'motion/react'
import styles from './Hero.module.css'
import RollingLabel from './RollingLabel'
import DeskSketch, { DESK_DRAW_DURATION } from './DeskSketch'
import HandwrittenText from './HandwrittenText'
import TransitionLink from './TransitionLink'
import {
  follow,
  instant,
  revealItem,
  spring,
} from '../utils/motionTokens'
import { STORY, onLandingStart } from '../utils/introChoreography'

const RESUME_HREF = 'https://www.linkedin.com/in/soumyadeep-dutta/'
const WRITE_HREF = 'mailto:imsoumyadeepdutta@gmail.com'

function MagneticCta({
  href,
  className,
  ariaLabel,
  onClick,
  target,
  rel,
  children,
}) {
  const ref = useRef(null)
  const prefersReduced = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const springX = useSpring(x, follow.magnetic)
  const springY = useSpring(y, follow.magnetic)

  const handleMove = (event) => {
    if (prefersReduced || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    x.set(dx * 0.22)
    y.set(dy * 0.22)
  }

  const handleLeave = () => {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.a
      ref={ref}
      href={href}
      className={className}
      aria-label={ariaLabel}
      target={target}
      rel={rel}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      initial="rest"
      whileHover="hover"
      whileTap={{ scale: 0.98 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onClick={onClick}
    >
      {children}
    </motion.a>
  )
}

/** `scene` is DeskWorld's status: "loading", "ready" or "flat". */
export default function Hero({ scene = 'flat' }) {
  const prefersReduced = useReducedMotion()
  const noteRef = useRef(null)
  const noteInView = useInView(noteRef, { once: true, amount: 0.35 })
  const [landed, setLanded] = useState(() => !!prefersReduced)
  const flat = scene === 'flat'

  // Act 3: the nav hands over, and the headline copy starts now.
  useEffect(() => {
    if (prefersReduced) {
      setLanded(true)
      return undefined
    }
    return onLandingStart(() => setLanded(true))
  }, [prefersReduced])

  const showCopy = prefersReduced || landed
  // Act 4: the caption is written as the pen reaches the desk.
  const showNote = prefersReduced || (landed && noteInView)
  const captionDelay = STORY.desk.drawAt + STORY.desk.captionAfterDraw
  const noteDelay =
    STORY.desk.drawAt +
    (flat ? DESK_DRAW_DURATION : STORY.desk.drawSeconds) -
    STORY.desk.textLeadIn

  return (
    <section className={styles.hero} id="about">
      <div className={`container ${styles.inner}`}>
        <motion.div
          className={styles.content}
          variants={{
            hidden: {},
            show: {
              transition: { delayChildren: stagger(STORY.headline.stagger) },
            },
          }}
          initial={prefersReduced ? false : 'hidden'}
          animate={showCopy ? 'show' : 'hidden'}
        >
          <HandwrittenText
            className={styles.hand}
            active={showCopy}
            delay={0.02}
          >
            Hi. I build the quiet parts of products.
          </HandwrittenText>

          <motion.h1 className={styles.name} variants={revealItem}>
            <span className={styles.nameLine}>
              <motion.span
                className={styles.nameWord}
                initial={prefersReduced ? false : { y: '115%' }}
                animate={showCopy ? { y: '0%' } : { y: '115%' }}
                transition={
                  prefersReduced ? instant : { ...spring.slow, delay: 0.06 }
                }
              >
                Soumyadeep
              </motion.span>
            </span>
            <span className={styles.nameLine}>
              <motion.span
                className={styles.nameWord}
                initial={prefersReduced ? false : { y: '115%' }}
                animate={showCopy ? { y: '0%' } : { y: '115%' }}
                transition={
                  prefersReduced ? instant : { ...spring.slow, delay: 0.14 }
                }
              >
                Dutta
              </motion.span>
            </span>
          </motion.h1>

          <motion.p className={styles.role} variants={revealItem}>
            Backend engineer at KFin Technologies · Node.js, Python, AWS
          </motion.p>

          <motion.p className={styles.bio} variants={revealItem}>
            Five years in backend. Today I run production AWS for LAMF, a
            loan-against-mutual-fund platform used by 23 AMCs that moves close
            to ₹1 crore a day. On the side I build MCP servers and a local RAG
            system, because the quiet parts of products keep getting smarter.
          </motion.p>

          <motion.div className={styles.ctaRow} variants={revealItem}>
            <MagneticCta
              href={RESUME_HREF}
              className={styles.ctaPrimary}
              ariaLabel="Resume"
              target="_blank"
              rel="noopener noreferrer"
            >
              <RollingLabel>Resume</RollingLabel>
            </MagneticCta>
            <MagneticCta
              href={WRITE_HREF}
              className={styles.ctaSecondary}
              ariaLabel="Write me"
            >
              <RollingLabel>Write me</RollingLabel>
            </MagneticCta>
          </motion.div>
        </motion.div>

        <div ref={noteRef} className={styles.deskStage}>
          {/* The 3D desk is framed to this box; see src/three/deskScene.js. */}
          <div className={styles.deskFrame} data-shot="desk">
            {flat && <DeskSketch play={showNote} delay={STORY.desk.drawAt} />}
          </div>
          <aside className={styles.note} aria-label="A note from the desk">
            <HandwrittenText
              className={styles.noteHand}
              active={showNote}
              delay={captionDelay}
            >
              a note from the desk
            </HandwrittenText>
            <motion.p
              className={styles.noteBody}
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={showNote ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              transition={
                prefersReduced ? instant : { ...spring.reveal, delay: noteDelay }
              }
            >
              Most days I am chasing a queue that should have drained an hour
              ago, or watching Athena turn a messy log lake into something a
              human can query. I like that kind of problem.
            </motion.p>
          </aside>
        </div>
      </div>
      {!flat && (
        <nav className={styles.hotspots} aria-label="On the desk">
          <a href="#quiet" data-hotspot="laptop" data-at="0.62 1 0.3" className={styles.hotspot}>
            <span>what I run</span>
          </a>
          <TransitionLink to="/blog" data-hotspot="books" data-at="0.6 1 0.5" className={styles.hotspot}>
            <span>what I write down</span>
          </TransitionLink>
          <a href="#contact" data-hotspot="letter" data-at="0 1 0.5" data-side="left" className={styles.hotspot}>
            <span>write to me</span>
          </a>
        </nav>
      )}
    </section>
  )
}
