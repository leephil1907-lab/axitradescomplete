import PageHero from './axi/PageHero';
import { FINANCIAL_GLOSSARY } from './ToolsView';
import React, { useState } from 'react';
import { ViewType } from '../types';
import { BookOpen, PlayCircle, CheckCircle2, ChevronRight, Award, GraduationCap, Clock, MonitorPlay, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { ACADEMY_PAGES, type AcademySlug } from '../config/sectionRoutes';
import AcademyVideoPlayer from './AcademyVideoPlayer';

interface AcademyViewProps {
  setView: (view: ViewType) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  navigate?: (path: string) => void;
}

export default function AcademyView({ setView, showToast, navigate }: AcademyViewProps) {
  const [activeCourse, setActiveCourse] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'courses' | 'articles' | 'glossary'>('courses');
  const [openArticle, setOpenArticle] = useState<number | null>(null);
  const [quizStarted, setQuizStarted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizQuestion, setQuizQuestion] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const COURSES = [
    {
      id: 1,
      title: 'Basics of CFD Trading',
      duration: '45 Min',
      lessons: 5,
      level: 'Beginner',
      image: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&q=80&w=800',
      description: 'Learn the fundamental concepts of Contracts for Difference (CFDs), how they work, and why traders use them.',
      playlistId: 'PLnSelbHUB6GQuVB5eX0aZSR-mpHRzgyI3'
    },
    {
      id: 2,
      title: 'Technical Analysis Masterclass',
      duration: '2 Hours',
      lessons: 12,
      level: 'Intermediate',
      image: 'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?auto=format&fit=crop&q=80&w=800',
      description: 'Master chart patterns, Japanese candlesticks, and technical indicators to improve your market timing.',
      courseUrl: 'https://www.axi.com/int/learn-to-trade/axi-academy/technical-analysis'
    },
    {
      id: 3,
      title: 'Risk Management Strategies',
      duration: '1 Hour',
      lessons: 8,
      level: 'Advanced',
      image: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&q=80&w=800',
      description: 'Discover how professional traders manage their capital, set stop losses, and protect their downside.',
      courseUrl: 'https://www.axi.com/int/learn-to-trade/axi-academy/risk-management'
    }
  ];

  const activeCourseData = COURSES.find((course) => course.id === activeCourse) ?? null;

  React.useEffect(() => {
    if (activeCourse === null) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setActiveCourse(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeCourse]);

  const QUIZ_QUESTIONS = [
    {
      question: "What does CFD stand for?",
      options: ["Contract For Deposit", "Contract For Difference", "Currency Forex Derivative", "Commodity Futures Desk"],
      correct: 1
    },
    {
      question: "If you 'go long' on a CFD, what are you expecting?",
      options: ["The price to go down", "The price to go up", "The price to stay the same", "The market to close"],
      correct: 1
    },
    {
      question: "What is leverage in CFD trading?",
      options: ["A guarantee against losses", "A tool that only increases profits", "Using borrowed capital to increase the potential return (and risk)", "A type of trading platform"],
      correct: 2
    }
  ];

  const handleAnswer = (index: number) => {
    if (index === QUIZ_QUESTIONS[quizQuestion].correct) {
      setQuizScore(s => s + 1);
    }
    
    if (quizQuestion < QUIZ_QUESTIONS.length - 1) {
      setQuizQuestion(q => q + 1);
    } else {
      setQuizFinished(true);
      if (quizScore + (index === QUIZ_QUESTIONS[quizQuestion].correct ? 1 : 0) === QUIZ_QUESTIONS.length) {
        showToast("Perfect score! You've mastered the basics.", "success");
      }
    }
  };

  return (
    <div className="site-editorial-page min-h-screen">
      <PageHero label="Education" title="Axi Academy" description="Build market knowledge with courses, trading guides and interactive lessons for every experience level.">
        <a href="#academy-courses" className="home-button home-button-primary">Explore courses</a>
      </PageHero>

      {navigate && (
        <section className="home-shell pt-10">
          <p className="home-kicker"><span aria-hidden="true">/// </span>ACADEMY LIBRARY</p>
          <h2 className="home-heading">Glossaries, webinars and eBooks</h2>
          <div className="section-link-grid">
            {(Object.keys(ACADEMY_PAGES) as AcademySlug[]).map(slug => (
              <a
                key={slug}
                className="section-link-tile reference-cut"
                data-spa="true"
                href={ACADEMY_PAGES[slug].path}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(ACADEMY_PAGES[slug].path); }}
              >
                <span className="section-link-tile-title">{ACADEMY_PAGES[slug].title}</span>
                <span className="section-link-tile-sub">Free</span>
                <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
              </a>
            ))}
          </div>
        </section>
      )}

      <div id="academy-courses" tabIndex={-1} className="home-shell scroll-mt-24 py-12">
        {/* Content tabs — sheet pattern */}
        <div className="flex flex-wrap gap-2 mb-8" role="tablist" aria-label="Academy sections">
          {([['courses', 'Courses'], ['articles', 'Articles'], ['glossary', 'Glossary']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition cursor-pointer ${
                activeTab === id ? 'bg-[#E3000F] text-white border-[#E3000F] shadow-md shadow-red-500/20' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'courses' && (
        <>
        <h2 className="text-3xl font-bold text-slate-900 mb-8 flex items-center gap-3">
          <BookOpen className="w-8 h-8 text-[#E3000F]" /> Featured Courses
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {COURSES.map((course) => (
            <div key={course.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col hover:shadow-md transition-shadow">
              <div className="h-48 relative group cursor-pointer" onClick={() => setActiveCourse(course.id)}>
                <img src={course.image} alt={course.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <PlayCircle className="w-16 h-16 text-white" />
                </div>
                <div className="absolute top-3 left-3 bg-white text-slate-900 text-xs font-bold px-2.5 py-1 rounded">
                  {course.level}
                </div>
              </div>
              <div className="p-5 flex flex-col flex-1">
                <h3 className="font-bold text-xl text-slate-900 mb-2">{course.title}</h3>
                <p className="text-slate-600 text-sm mb-4 flex-1">{course.description}</p>
                
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 border-t border-slate-100 pt-4 mt-auto">
                  <span className="flex items-center gap-1.5"><Clock className="w-4 h-4 text-[#E3000F]" /> {course.duration}</span>
                  <span className="flex items-center gap-1.5"><MonitorPlay className="w-4 h-4 text-[#E3000F]" /> {course.lessons} Lessons</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        </>
        )}

        {activeTab === 'articles' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: "A beginner's guide to CFD trading",
                tag: 'Basics',
                body: 'A CFD is an agreement to exchange the difference in an instrument\u2019s price between the time you open a position and the time you close it. You never own the underlying asset — you profit or lose based on the price move, and leverage means both gains and losses are amplified. Start on a demo account, learn the order ticket, and only then risk real capital.',
              },
              {
                title: 'Building a risk-management plan',
                tag: 'Risk',
                body: 'Decide before every trade how much of your account you are willing to lose — many traders cap single-trade risk at 1–2% of equity. Place a stop-loss with every position, size your lot so the stop distance matches that risk budget, and avoid concentrating exposure in one correlated instrument. Consistency beats any single prediction.',
              },
              {
                title: 'How to read an economic calendar',
                tag: 'Markets',
                body: 'The calendar lists upcoming macro releases with their forecast and previous values. High-impact events — rate decisions, inflation and employment prints — tend to widen spreads and spike volatility in the minutes around publication. Check the calendar before placing trades, and consider reducing exposure if you are not prepared for the move.',
              },
            ].map((article, idx) => (
              <div key={article.title} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                <div className="p-5 flex-1">
                  <span className="text-[9px] font-black uppercase tracking-widest text-[#E3000F] bg-red-50 border border-red-100 px-2 py-0.5 rounded">{article.tag}</span>
                  <h3 className="mt-3 font-bold text-lg text-slate-900">{article.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-6">
                    {openArticle === idx ? article.body : article.body.slice(0, 110) + '…'}
                  </p>
                </div>
                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => setOpenArticle(openArticle === idx ? null : idx)}
                    className="text-xs font-black uppercase tracking-wider text-[#E3000F] hover:underline cursor-pointer"
                  >
                    {openArticle === idx ? 'Show less' : 'Read article'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'glossary' && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <BookOpen className="w-7 h-7 text-[#E3000F]" /> Trading glossary
            </h2>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
              {Object.entries(FINANCIAL_GLOSSARY).map(([term, definition]) => (
                <div key={term}>
                  <dt className="text-sm font-black text-slate-900 uppercase tracking-wide">{term}</dt>
                  <dd className="mt-1 text-sm leading-6 text-slate-500">{definition}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* Interactive Quiz Module */}
        <div className="mt-16 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="flex flex-col md:flex-row">
            <div className="md:w-1/3 bg-slate-900 p-8 text-white flex flex-col justify-center relative overflow-hidden">
              <div className="absolute -right-10 -bottom-10 opacity-10">
                <Award className="w-64 h-64" />
              </div>
              <h3 className="text-2xl font-bold mb-4 relative z-10">Knowledge Check</h3>
              <p className="text-slate-400 mb-8 relative z-10">Test your understanding of the basics of CFD trading to earn your first academy badge.</p>
              {!quizStarted && !quizFinished && (
                <button 
                  onClick={() => { setQuizStarted(true); setQuizQuestion(0); setQuizScore(0); setQuizFinished(false); }}
                  className="bg-[#E3000F] hover:bg-red-700 text-white font-bold py-3 px-6 rounded transition w-full relative z-10"
                >
                  Start Quiz
                </button>
              )}
              {quizFinished && (
                <button 
                  onClick={() => { setQuizStarted(true); setQuizQuestion(0); setQuizScore(0); setQuizFinished(false); }}
                  className="bg-transparent border border-white hover:bg-white hover:text-slate-900 font-bold py-3 px-6 rounded transition w-full relative z-10 mt-4"
                >
                  Retake Quiz
                </button>
              )}
            </div>
            
            <div className="md:w-2/3 p-8">
              {!quizStarted && !quizFinished && (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-12">
                  <MonitorPlay className="w-16 h-16 mb-4 text-slate-300" />
                  <p>Click "Start Quiz" to begin the knowledge check.</p>
                </div>
              )}
              
              {quizStarted && !quizFinished && (
                <div className="flex flex-col h-full">
                  <div className="mb-6">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-bold text-[#E3000F] uppercase tracking-wider">
                        Question {quizQuestion + 1} of {QUIZ_QUESTIONS.length}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        {Math.round(((quizQuestion) / QUIZ_QUESTIONS.length) * 100)}% Completed
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div 
                        className="bg-[#E3000F] h-full rounded-full transition-all duration-500"
                        style={{ width: `${((quizQuestion) / QUIZ_QUESTIONS.length) * 100}%` }}
                      />
                    </div>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div 
                      key={quizQuestion}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex flex-col"
                    >
                      <h4 className="text-xl font-bold text-slate-900 mb-6">{QUIZ_QUESTIONS[quizQuestion].question}</h4>
                      
                      <div className="flex flex-col gap-3">
                        {QUIZ_QUESTIONS[quizQuestion].options.map((opt, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleAnswer(idx)}
                            className="text-left p-4 rounded-lg border border-slate-200 hover:border-[#E3000F] hover:bg-red-50 transition-colors font-medium text-slate-700 flex justify-between items-center group shadow-sm"
                          >
                            {opt}
                            <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-[#E3000F] opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              )}

              {quizFinished && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="h-full flex flex-col items-center justify-center text-center py-8"
                >
                  <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 ${quizScore === QUIZ_QUESTIONS.length ? 'bg-emerald-100 text-emerald-500' : 'bg-slate-100 text-slate-500'}`}>
                    <Award className="w-12 h-12" />
                  </div>
                  <h4 className="text-2xl font-bold text-slate-900 mb-2">Quiz Complete!</h4>
                  <p className="text-slate-600 mb-6">
                    You scored <span className="font-bold text-slate-900">{quizScore}</span> out of <span className="font-bold text-slate-900">{QUIZ_QUESTIONS.length}</span>.
                  </p>
                  
                  {quizScore === QUIZ_QUESTIONS.length ? (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-lg flex items-center gap-2 font-medium">
                      <CheckCircle2 className="w-5 h-5" /> Excellent work! You've mastered this topic.
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 text-amber-700 px-4 py-3 rounded-lg flex items-center gap-2 font-medium">
                      Review the course materials and try again to get a perfect score!
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Course video modal */}
      <AnimatePresence>
        {activeCourseData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/90 backdrop-blur-sm"
              onClick={() => setActiveCourse(null)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={activeCourseData.title}
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="bg-black w-full max-w-4xl relative z-10 rounded-xl overflow-hidden shadow-2xl border border-slate-700"
            >
              <div className="flex items-center justify-between gap-4 px-5 py-4 text-white">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-bold">{activeCourseData.title}</h3>
                  <p className="text-xs text-slate-400">{activeCourseData.level} · {activeCourseData.lessons} Lessons · {activeCourseData.duration}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setActiveCourse(null)}
                  className="shrink-0 rounded-full bg-white/10 p-2 text-white hover:bg-[#E3000F]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="aspect-video w-full">
                <AcademyVideoPlayer
                  title={activeCourseData.title}
                  poster={activeCourseData.image}
                  playlistId={'playlistId' in activeCourseData ? activeCourseData.playlistId : undefined}
                  courseUrl={'courseUrl' in activeCourseData ? activeCourseData.courseUrl : undefined}
                />
              </div>
              <p className="px-5 py-4 text-sm leading-6 text-slate-300">{activeCourseData.description}</p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
