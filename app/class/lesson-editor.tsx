'use client'
import { useEffect, useRef, useState } from 'react'
import { Mic, Plus, Trash2, BookOpen, ArrowRight } from 'lucide-react'
import { Recorder, type Clip } from '../audio'
import { blankLesson, blankMistake, lessonError, type Lesson, type Mistake } from '../lesson'
import { ui, locale } from '../locale'
import { api, newKey, Question, useClip, useTask } from './shared'
import { transcribe } from './speech'
import { useLanguageLock } from './voice-language'

export function LessonEditor({ create, busy }: {
  create: (lesson?: Lesson) => void
  busy: boolean
}) {
  const [custom, setCustom] = useState(false)
  const [lesson, set] = useState(blankLesson)
  const [review, setReview] = useState(false)
  const [approved, approve] = useState(false)
  const [task, setTask] = useState('')
  const { clip, change, lock, recording } = useClip()
  const { run, err, busy: waiting } = useTask()
  const editor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (review && custom) editor.current?.focus()
  }, [review, custom])
  const locked = busy || waiting || recording
  useLanguageLock(locked)

  function update(patch: Partial<Lesson>) {
    approve(false)
    set({ ...lesson, ...patch })
  }
  function editGroup(index: number, patch: Partial<Mistake>) {
    update({ mistakes: lesson.mistakes.map((group,i) => i === index ? { ...group, ...patch } : group) })
  }
  function acceptClip(note?: Clip) {
    change(note)
    if (!note) return
    setTask('Transcribing…')
    void run(async () => {
      const { text } = await transcribe(note, 'question')
      if (text.length > 360) throw new Error(ui('Try a shorter recording or edit your steps.'))
      update({ question: text })
    })
  }
  function generate() {
    setTask('Generating…')
    void run(async () => {
      const result = await api('generate', newKey(), {
        question: lesson.question, language: locale(),
      })
      set(result)
      approve(false)
      setReview(true)
    })
  }
  const problem = lessonError(lesson)
  return (
    <>
      <div className="questionTabs" role="group" aria-label={ui("Class details")}>
        <button type="button" disabled={locked} aria-pressed={!custom} onClick={() => setCustom(false)}>
          <BookOpen />{ui('Example')}
        </button>
        <button type="button" disabled={locked} aria-pressed={custom} onClick={() => setCustom(true)}>
          <Mic />{ui('My question')}
        </button>
      </div>
      {!custom ? <Question /> : (
        <div className="lessonEditor" ref={editor} tabIndex={-1}>
          {!review ? <>
            <p>{ui('Ask a maths question with a numerical answer.')}</p>
            <fieldset disabled={waiting || busy}>
              <Recorder student autoStop recordLabel={ui('Record question')} clip={clip}
                change={acceptClip} lock={lock} />
            </fieldset>
            <small>{ui('Sarvam transcribes this recording.')}</small>
            <label>{ui('Question')}
              <textarea value={lesson.question} maxLength={360} rows={3} disabled={locked}
                onChange={e => update({ question:e.target.value })}/>
            </label>
            <button type="button" className="primary" disabled={locked || !lesson.question.trim()} onClick={generate}>
              {ui('Generate groups and retry')}<ArrowRight />
            </button>
            <button type="button" className="textBtn" disabled={locked || !lesson.question.trim()}
              onClick={() => { update({ language: locale() }); setReview(true) }}>
              {ui('Set up manually')}
            </button>
          </> : <>
            <div className="lessonKeys">
              <Question text={lesson.question} language={lesson.language} />
              <button className="textBtn" type="button" disabled={locked}
                onClick={() => { approve(false); setReview(false) }}>{ui('Edit')} · {ui('Question')}</button>
              <label>{ui('Answer key')}
                <input maxLength={50} value={lesson.answer} onChange={e => update({ answer:e.target.value })}/>
              </label>
              <label>{ui('Try a new question')}
                <textarea maxLength={360} rows={3} value={lesson.retry} onChange={e => update({ retry:e.target.value })}/>
              </label>
              <label>{ui('Retry answer')}
                <input maxLength={50} value={lesson.retryAnswer} onChange={e => update({ retryAnswer:e.target.value })}/>
              </label>
              <small>{ui('Use numbers or fractions. Separate multiple answers with commas.')}</small>
            </div>
            <div className="lessonGroups">
              <h2>{ui('Answer groups')}</h2>
              {lesson.mistakes.map((g,i) => (
                <section className="lessonGroup" key={i}>
                  <div className="line spread">
                    <b>{ui('Group')} {i+1}</b>
                    <button className="icon" type="button" disabled={locked || lesson.mistakes.length === 1}
                      aria-label={ui('Remove group') + ' ' + (i+1)}
                      onClick={() => update({ mistakes:lesson.mistakes.filter((_,n) => n !== i) })}><Trash2 /></button>
                  </div>
                  <label>{ui('Mistake')}
                    <input maxLength={80} value={g.title} onChange={e => editGroup(i,{ title:e.target.value })}/>
                  </label>
                  <label>{ui('Describe the mistake')}
                    <textarea maxLength={280} rows={2} value={g.description} onChange={e => editGroup(i,{ description:e.target.value })}/>
                  </label>
                  <label>{ui('Hint')}
                    <textarea maxLength={320} rows={2} value={g.hint} onChange={e => editGroup(i,{ hint:e.target.value })}/>
                  </label>
                </section>
              ))}
              {lesson.mistakes.length < 5 && <button type="button" className="outline" disabled={locked}
                onClick={() => update({ mistakes:[...lesson.mistakes,blankMistake()] })}><Plus />{ui('Add group')}</button>}
            </div>
            {problem && <small role="status">{ui(problem)}</small>}
            <label className="consent">
              <input type="checkbox" disabled={locked || !!problem} checked={approved}
                onChange={e => approve(e.target.checked)} />
              {ui('I checked the answers, groups and retry.')}
            </label>
          </>}
          {waiting && <p role="status">{ui(task)}</p>}
          {err && !review && <p className="error" role="alert">{ui(err)}</p>}
        </div>
      )}
      {(!custom || review) && <button type="button" className="primary"
        disabled={locked || (custom && (!approved || !!problem))}
        onClick={() => create(custom ? lesson : undefined)}>
        {busy ? ui("Creating…") : ui("Create class")}<ArrowRight />
      </button>}
    </>
  )
}
