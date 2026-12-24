import { Fragment, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import styles from './StubbornProblemContact.module.css'
import HandwrittenText from './HandwrittenText'
import { useDealCard, useDealProgress } from '../hooks/useDeal'
import {
  ease,
  instant,
  respond,
  revealItem,
  rhythm,
  spring,
  staggerGroup,
  viewport,
  wordRise,
} from '../utils/motionTokens'

const EMAIL = 'mailto:imsoumyadeepdutta@gmail.com'
const GITHUB = 'https://github.com/soumyadeepdutta'
const LINKEDIN = 'https://www.linkedin.com/in/soumyadeep-dutta/'

const FACTS = [
  {
    title: 'AWS Solutions Architect',
    body: 'Associate certification in progress',
  },
  {
    title: 'B.Tech, Computer Science',
    body: 'CGPA 8.40',
  },
  {
    title: 'Kolkata, India',
    body: 'Bengali / English / Hindi',
  },
  {
    title: 'Outside the terminal',
    body: 'Bike rides, music, and technology exploration',
  },
]

const TITLE_LINES = [
  'Bring me the backend',
  'problem nobody wants',
  'to touch.',
]

const titleLineReveal = {
  hidden: { opacity: 0, y: '112%', rotate: 1.2 },
  show: {
    opacity: 1,
    y: '0%',
    rotate: 0,
    transition: spring.entrance,
  },
}

const BODY_LEAD = 'Or just say hello. I am always up for comparing notes on backend systems, AI tooling, and'
const BODY_MARKED = 'the strange bugs that reach production.'
const BODY = `${BODY_LEAD} ${BODY_MARKED}`

const LEAD_WORDS = BODY_LEAD.split(' ')
const BODY_WORDS = [
  ...LEAD_WORDS.map((text) => ({ text, marked: false })),
  ...BODY_MARKED.split(' ').map((text) => ({ text, marked: true })),
]

// One sequence: title lines land, the sentence is spoken word by word, the
// pen underlines the key phrase, then the actions arrive.
const BODY_START = 0.4
const UNDERLINE_START = BODY_START + BODY_WORDS.length * wordRise.step + 0.1
const UNDERLINE_STEP = 0.09
const UNDERLINE_STROKE = 0.14
const ACTIONS_START = 1

// Two slightly different pen strokes, alternated word to word.
const UNDERLINE_PATHS = [
  'M1 4.3 C 22 2.9, 46 5.2, 68 3.8 S 92 3.4, 99 4.1',
  'M1 3.8 C 18 5.1, 40 3.2, 62 4.4 S 90 4.8, 99 3.7',
]

const bodyReveal = { hidden: {}, show: {} }

const wordReveal = {
  hidden: { y: wordRise.from },
  show: (index) => ({
    y: '0%',
    transition: {
      ...spring.reveal,
      delay: BODY_START + index * wordRise.step,
    },
  }),
}

const underlineDraw = {
  hidden: { pathLength: 0, opacity: 0 },
  show: (index) => {
    const delay = UNDERLINE_START + index * UNDERLINE_STEP
    return {
      pathLength: 1,
      opacity: 1,
      transition: {
        pathLength: { duration: UNDERLINE_STROKE, delay, ease: ease.inOut },
        opacity: { duration: 0.06, delay },
      },
    }
  },
}

const mainGroup = staggerGroup()
const titleGroup = staggerGroup(rhythm.text)
const actionGroup = staggerGroup(rhythm.text, ACTIONS_START)
const factGroup = staggerGroup(rhythm.text, 0.2)

// Atmosphere, not a card: the bloom keeps its own slow tween.
const bloomTransition = { duration: 1.1, ease: ease.outExpo }

// Credentials slide in from the right and rest slightly askew.
const CREDENTIALS_POSE = { x: 48, y: 24, rotate: 2, scale: 0.95 }
const CREDENTIALS_REST = { rotate: -1 }

export default function StubbornProblemContact() {
  const prefersReduced = useReducedMotion()
  const credentialsRef = useRef(null)
  const credentialsProgress = useDealProgress(credentialsRef)
  const credentialsStyle = useDealCard(credentialsProgress, {
    from: CREDENTIALS_POSE,
    to: CREDENTIALS_REST,
  })

  return (
    <section
      className={styles.section}
      id="contact"
      aria-labelledby="contact-title"
    >
      <motion.div
        className={styles.contactBloom}
        initial={prefersReduced ? false : { opacity: 0, scale: 0.72 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={prefersReduced ? instant : bloomTransition}
        aria-hidden="true"
      />
      <div className={styles.inner}>
        <motion.div
          className={styles.main}
          variants={mainGroup}
          initial={prefersReduced ? false : 'hidden'}
          whileInView="show"
          viewport={viewport.text}
        >
          <HandwrittenText className={styles.hand}>
            send the stubborn one
          </HandwrittenText>
          <motion.h2
            id="contact-title"
            className={styles.title}
            variants={titleGroup}
          >
            {TITLE_LINES.map((line) => (
              <span className={styles.titleMask} key={line}>
                <motion.span
                  className={styles.titleLine}
                  variants={titleLineReveal}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </motion.h2>
          <motion.p className={styles.body} variants={bodyReveal}>
            <span className={styles.srOnly}>{BODY}</span>
            <span aria-hidden="true">
              {BODY_WORDS.map((word, index) => (
                <Fragment key={index}>
                  {index > 0 ? ' ' : null}
                  <span className={styles.wordMask}>
                    <motion.span
                      className={styles.word}
                      variants={wordReveal}
                      custom={index}
                    >
                      {word.text}
                    </motion.span>
                    {word.marked ? (
                      <svg
                        className={styles.underline}
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        fill="none"
                      >
                        <motion.path
                          d={UNDERLINE_PATHS[index % 2]}
                          variants={underlineDraw}
                          custom={index - LEAD_WORDS.length}
                        />
                      </svg>
                    ) : null}
                  </span>
                </Fragment>
              ))}
            </span>
          </motion.p>
          <motion.div
            className={styles.actions}
            variants={actionGroup}
          >
            <motion.a
              href={EMAIL}
              className={styles.emailCta}
              variants={revealItem}
              whileHover={prefersReduced ? undefined : respond.lift}
              whileTap={prefersReduced ? undefined : respond.press}
              transition={spring.hover}
            >
              <span className={styles.emailLabel}>Email me</span>
              <span className={styles.arrowShell} aria-hidden="true">
                ↗
              </span>
            </motion.a>
            <motion.a
              href={GITHUB}
              className={styles.outlineCta}
              target="_blank"
              rel="noopener noreferrer"
              variants={revealItem}
              whileHover={prefersReduced ? undefined : respond.lift}
              whileTap={prefersReduced ? undefined : respond.press}
              transition={spring.hover}
            >
              GitHub
            </motion.a>
            <motion.a
              href={LINKEDIN}
              className={styles.outlineCta}
              target="_blank"
              rel="noopener noreferrer"
              variants={revealItem}
              whileHover={prefersReduced ? undefined : respond.lift}
              whileTap={prefersReduced ? undefined : respond.press}
              transition={spring.hover}
            >
              LinkedIn
            </motion.a>
          </motion.div>
        </motion.div>

        <motion.aside
          ref={credentialsRef}
          className={styles.credentials}
          aria-label="A few other things"
          style={credentialsStyle ?? CREDENTIALS_REST}
        >
          <HandwrittenText className={styles.credHand} delay={0.18}>
            a few other things
          </HandwrittenText>
          <motion.ul
            className={styles.factList}
            variants={factGroup}
            initial={prefersReduced ? false : 'hidden'}
            whileInView="show"
            viewport={viewport.text}
          >
            {FACTS.map((fact) => (
              <motion.li
                key={fact.title}
                className={styles.fact}
                variants={revealItem}
              >
                <p className={styles.factTitle}>{fact.title}</p>
                <p className={styles.factBody}>{fact.body}</p>
              </motion.li>
            ))}
          </motion.ul>
        </motion.aside>
      </div>
    </section>
  )
}
