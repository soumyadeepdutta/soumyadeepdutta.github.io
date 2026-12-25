import { motion, useReducedMotion } from 'motion/react'
import styles from './QuietParts.module.css'
import HandwrittenText from './HandwrittenText'
import { revealItem, staggerGroup, viewport } from '../utils/motionTokens'

const group = staggerGroup()

/** Each step's `shot` is a camera position in src/three/shots.js. */
const STAGES = [
  {
    shot: 'ingest',
    label: '01 / INGEST',
    title: 'Firehose',
    body: 'Every event the platform emits lands here first.',
    value: '10,000,000+',
    unit: 'log events a day',
  },
  {
    shot: 'catalog',
    label: '02 / CATALOG',
    title: 'AWS Glue',
    body: 'Messy records go in one side. They come out with a schema, so the next step knows what it is holding.',
  },
  {
    shot: 'store',
    label: '03 / STORE',
    title: 'S3 Parquet',
    body: 'Filed by column, so a question only has to open the drawers it needs.',
  },
  {
    shot: 'query',
    label: '04 / QUERY',
    title: 'Athena',
    body: 'Then a human asks something, and the answer travels back up to the desk.',
    value: '<3s',
    unit: 'per query, down from 15s',
  },
]

function Step({ shot, children }) {
  const prefersReduced = useReducedMotion()
  return (
    <div className={styles.step} data-shot={shot}>
      <motion.div
        className={styles.copy}
        variants={group}
        initial={prefersReduced ? false : 'hidden'}
        whileInView="show"
        viewport={viewport.text}
      >
        {children}
      </motion.div>
    </div>
  )
}

/** The machine room under the desk: LAMF's log pipeline, one stop at a time. */
export default function QuietParts() {
  return (
    <section className={styles.section} id="quiet" aria-labelledby="quiet-title">
      <div className="container">
        <Step shot="under">
          <HandwrittenText className={styles.hand}>under the desk</HandwrittenText>
          <motion.h2 id="quiet-title" className={styles.title} variants={revealItem}>
            These are the quiet parts.
          </motion.h2>
          <motion.p className={styles.body} variants={revealItem}>
            LAMF is a loan-against-mutual-fund platform for 23 AMCs, where
            throughput, auditability, and recovery all matter at once. This is
            how I keep an eye on it.
          </motion.p>
        </Step>

        {STAGES.map((stage) => (
          <Step key={stage.shot} shot={stage.shot}>
            <motion.p className={`mono ${styles.label}`} variants={revealItem}>
              {stage.label}
            </motion.p>
            <motion.h3 className={styles.stageName} variants={revealItem}>
              {stage.title}
            </motion.h3>
            <motion.p className={styles.body} variants={revealItem}>
              {stage.body}
            </motion.p>
            {stage.value && (
              <motion.p className={styles.metric} variants={revealItem}>
                <strong className={styles.value}>{stage.value}</strong>
                <span className={styles.unit}>{stage.unit}</span>
              </motion.p>
            )}
          </Step>
        ))}

        <Step shot="whole">
          <motion.p className={`mono ${styles.label}`} variants={revealItem}>
            THE HARD PART
          </motion.p>
          <motion.h3 className={styles.lesson} variants={revealItem}>
            Make failure visible before it becomes customer-facing.
          </motion.h3>
          <motion.p className={styles.body} variants={revealItem}>
            Prometheus, Tempo, and Grafana trace the whole path, so the desk can
            stay this calm.
          </motion.p>
        </Step>
      </div>
    </section>
  )
}
