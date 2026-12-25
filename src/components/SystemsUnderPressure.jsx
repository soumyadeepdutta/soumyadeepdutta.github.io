import { useRef, useState } from 'react'
import {
  LayoutGroup,
  motion,
  useReducedMotion,
} from 'motion/react'
import styles from './SystemsUnderPressure.module.css'
import DealSlot from './DealSlot'
import { useDealProgress } from '../hooks/useDeal'
import {
  instant,
  respond,
  revealItem,
  spring,
  staggerGroup,
  viewport,
} from '../utils/motionTokens'

const headerGroup = staggerGroup()

// Group SIP leads; the labs slide out from behind it.
const CASE_POSES = {
  sip: { y: 36, scale: 0.96 },
  simplete: { x: -56, y: 20, rotate: -1.5, rotateY: -4, scale: 0.94 },
  artha: { x: -64, y: 28, rotate: 1.5, rotateY: -4, scale: 0.94 },
}

export default function SystemsUnderPressure() {
  const prefersReduced = useReducedMotion()
  const [activeCase, setActiveCase] = useState('sip')
  const secondaryRef = useRef(null)
  const secondaryProgress = useDealProgress(secondaryRef)

  const activeSurface = (id) =>
    activeCase === id ? (
      <motion.span
        className={styles.caseActive}
        layoutId="secondary-case-active"
        style={{
          borderRadius: id === 'sip' ? 22 : 20,
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.2), inset 0 -24px 42px rgba(9, 12, 18, 0.08)',
        }}
        transition={prefersReduced ? instant : spring.highlight}
        aria-hidden="true"
      />
    ) : null

  return (
    <section
      className={styles.section}
      id="systems"
      aria-labelledby="systems-title"
    >
      <div className={styles.inner}>
        <motion.header
          className={styles.header}
          variants={headerGroup}
          initial={prefersReduced ? false : 'hidden'}
          whileInView="show"
          viewport={viewport.text}
        >
          <motion.h2
            id="systems-title"
            className={styles.title}
            variants={revealItem}
          >
            <span className={styles.titleLine}>A few systems</span>
            <span className={styles.titleLine}>I know well.</span>
          </motion.h2>
          <motion.p className={styles.intro} variants={revealItem}>
            The domains changed. I kept looking for the fragile parts and making
            them easier to see.
          </motion.p>
        </motion.header>

        <LayoutGroup id="secondary-casework">
          <div
            ref={secondaryRef}
            className={styles.secondary}
            onPointerLeave={() => setActiveCase('sip')}
          >
            <DealSlot
              className={`${styles.caseSlot} ${styles.sipSlot}`}
              progress={secondaryProgress}
              index={0}
              count={3}
              from={CASE_POSES.sip}
            >
              <motion.article
                className={`${styles.caseCard} ${styles.sip}`}
                data-active={activeCase === 'sip' ? 'true' : undefined}
                aria-label="Group SIP"
                tabIndex={0}
                onPointerEnter={() => setActiveCase('sip')}
                onFocus={() => setActiveCase('sip')}
                onClick={() => setActiveCase('sip')}
                whileHover={prefersReduced ? undefined : respond.lift}
                whileTap={prefersReduced ? undefined : respond.press}
                transition={spring.hover}
              >
                {activeSurface('sip')}
                <div className={styles.sipHeader}>
                  <h3 className={styles.sipName}>Group SIP</h3>
                  <p className={styles.sipRole}>Salary-linked SIPs across AMCs</p>
                  <p className={styles.sipSummary}>
                    Owned the backend, led five engineers, and built it end to
                    end on ECS with CDK. It is now in its sales phase.
                  </p>
                </div>

                <div className={styles.sipProof}>
                  <div className={styles.sipTeam}>
                    <p className={styles.sipTeamValue}>05</p>
                    <p className={styles.sipTeamLabel}>engineers led</p>
                  </div>
                  <div className={styles.sipShip}>
                    <p className={styles.sipShipValue}>0→1</p>
                    <p className={`mono ${styles.sipShipStack}`}>
                      NESTJS &nbsp;/&nbsp; ECS &nbsp;/&nbsp; CDK
                    </p>
                  </div>
                </div>

                <p className={styles.sipLesson}>
                  The architecture, deployment, and team had to move together.
                  Owning only one would not have been enough.
                </p>
              </motion.article>
            </DealSlot>

            <div className={styles.labs}>
              <DealSlot
                className={styles.caseSlot}
                progress={secondaryProgress}
                index={1}
                count={3}
                from={CASE_POSES.simplete}
              >
                <motion.article
                  className={`${styles.caseCard} ${styles.lab} ${styles.labSimplete}`}
                  data-active={activeCase === 'simplete' ? 'true' : undefined}
                  aria-label="Simplete-PMS"
                  tabIndex={0}
                  onPointerEnter={() => setActiveCase('simplete')}
                  onFocus={() => setActiveCase('simplete')}
                  onClick={() => setActiveCase('simplete')}
                  whileHover={prefersReduced ? undefined : respond.lift}
                  whileTap={prefersReduced ? undefined : respond.press}
                  transition={spring.hover}
                >
                  {activeSurface('simplete')}
                  <div>
                    <p className={`mono ${styles.labKind}`}>PROJECTS FOR AGENTS</p>
                    <h3 className={styles.labName}>Simplete-PMS</h3>
                    <p className={styles.labBody}>
                      A self-hosted project system with RBAC, timelines, and an
                      MCP server over HTTP.
                    </p>
                  </div>
                  <p className={`mono ${styles.labStack}`}>
                    React / Fastify / MongoDB / MCP
                  </p>
                </motion.article>
              </DealSlot>

              <DealSlot
                className={styles.caseSlot}
                progress={secondaryProgress}
                index={2}
                count={3}
                from={CASE_POSES.artha}
              >
                <motion.article
                  className={`${styles.caseCard} ${styles.lab} ${styles.labArtha}`}
                  data-active={activeCase === 'artha' ? 'true' : undefined}
                  aria-label="Artha"
                  tabIndex={0}
                  onPointerEnter={() => setActiveCase('artha')}
                  onFocus={() => setActiveCase('artha')}
                  onClick={() => setActiveCase('artha')}
                  whileHover={prefersReduced ? undefined : respond.lift}
                  whileTap={prefersReduced ? undefined : respond.press}
                  transition={spring.hover}
                >
                  {activeSurface('artha')}
                  <div>
                    <p className={`mono ${styles.labKind}`}>FINANCE, KEPT LOCAL</p>
                    <h3 className={styles.labName}>Artha</h3>
                    <p className={styles.labBody}>
                      RAG over bank statements with exact ledgers in SQLite and
                      local recall through Ollama and Qdrant.
                    </p>
                  </div>
                  <p className={`mono ${styles.labStack}`}>
                    Python / Ollama / Qdrant / SQLite
                  </p>
                </motion.article>
              </DealSlot>
            </div>
          </div>
        </LayoutGroup>
      </div>
    </section>
  )
}
