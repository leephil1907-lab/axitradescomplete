import PageHero from './axi/PageHero';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Mail, BookOpen, Clock, Calendar, ArrowRight, Rss, ArrowUpRight } from 'lucide-react';

import { INSIGHT_POSTS, INSIGHT_CATEGORIES, type InsightPost, type InsightCategory } from '../config/insights';
import { insightPath, insightCategoryPath } from '../config/publicRoutes';

interface BlogViewProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  /** Navigate to a real article URL (/insights/<slug>). */
  navigate?: (path: string) => void;
  /** Category preselected from the URL (/insights/category/<cat>). */
  initialCategory?: string;
}

export default function BlogView({ showToast, navigate, initialCategory }: BlogViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(
    initialCategory
      ? (INSIGHT_CATEGORIES.find(c => c.toLowerCase().replace(/\s+/g, '-') === initialCategory.toLowerCase()) ?? 'All')
      : 'All'
  );
  const [emailInput, setEmailInput] = useState('');

  const categories: string[] = ['All', ...INSIGHT_CATEGORIES];

  /** Open an article at its own URL; fall back to the modal if no router is wired. */
  const openArticle = (post: InsightPost) => {
    if (navigate) navigate(insightPath(post.slug));
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput || !emailInput.includes('@')) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    showToast('Success! You have subscribed to Axi Daily Market Briefings.', 'success');
    setEmailInput('');
  };

  const filteredPosts = INSIGHT_POSTS.filter(post => {
    const matchesSearch = post.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          post.excerpt.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || post.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const featuredPost = INSIGHT_POSTS.find(post => post.featured);
  const regularPosts = filteredPosts.filter(post => !post.featured || selectedCategory !== 'All');

  return (
    <div className="site-editorial-page">
      <PageHero label="Market insights" title="Axi Live Intelligence Blog" description="Read market analysis, digital asset research and trading guides." />
      <div className="home-shell flex flex-col gap-12 py-12 md:py-16">

      {/* Interactive Controls Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Search Bar */}
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search articles, technical terms..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 focus:border-brand-red focus:bg-white rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 font-semibold focus:outline-none transition shadow-inner"
          />
        </div>

        {/* Categories Scroller */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                if (navigate) navigate(cat === 'All' ? '/insights' : insightCategoryPath(cat));
              }}
              className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider border whitespace-nowrap transition duration-150 cursor-pointer ${
                selectedCategory === cat 
                  ? 'bg-brand-red text-white border-brand-red shadow-sm' 
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-500'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Blog Feed display */}
      <div className="flex flex-col gap-10">
        
        {/* Featured Post (Only visible when Category Filter is "All" or match featured post, and no active narrow search) */}
        {selectedCategory === 'All' && searchTerm === '' && featuredPost && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 h-64 lg:h-auto min-h-[280px] relative">
              <img 
                src={featuredPost.image} 
                alt={featuredPost.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <span className="absolute top-4 left-4 bg-brand-red text-white text-[10px] font-black uppercase px-3 py-1.5 rounded-md shadow-sm tracking-widest">
                Featured Analysis
              </span>
            </div>

            <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-3">
                <span className="text-[10px] font-black uppercase text-brand-red tracking-wider">
                  {featuredPost.category}
                </span>
                <h2 className="text-xl md:text-2xl font-black text-brand-dark tracking-tight leading-tight uppercase hover:text-brand-red cursor-pointer transition">
                  <a
                    data-spa="true"
                    href={insightPath(featuredPost.slug)}
                    onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openArticle(featuredPost); }}
                    className="no-underline text-inherit"
                  >
                    {featuredPost.title}
                  </a>
                </h2>
                <p className="text-slate-500 text-xs font-semibold leading-relaxed mt-1">
                  {featuredPost.excerpt}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-bold text-slate-500">
                <div className="flex flex-col">
                  <span className="text-slate-700 font-extrabold">{featuredPost.author}</span>
                  <span className="text-[10px] text-slate-400 font-mono mt-0.5">{featuredPost.date} • {featuredPost.readTime}</span>
                </div>
                <a
                  data-spa="true"
                  href={insightPath(featuredPost.slug)}
                  onClick={e => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    openArticle(featuredPost);
                  }}
                  className="text-brand-red flex items-center gap-1 font-black uppercase tracking-wider hover:translate-x-1 transition duration-150 text-[10px] no-underline"
                >
                  Read article <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Regular Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {regularPosts.map((post) => (
            <motion.div
              layout
              key={post.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition duration-200 flex flex-col h-full justify-between"
            >
              <div>
                <div className="h-44 relative overflow-hidden">
                  <img 
                    src={post.image} 
                    alt={post.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-3 right-3 bg-brand-dark/85 backdrop-blur-sm text-white text-[9px] font-black uppercase px-2.5 py-1 rounded">
                    {post.category}
                  </span>
                </div>

                <div className="p-5 flex flex-col gap-2.5">
                  <span className="text-[9px] font-mono text-slate-400 font-bold flex items-center gap-1.5">
                    <Calendar className="w-3 h-3 text-brand-red" /> {post.date} • <Clock className="w-3 h-3 text-brand-red" /> {post.readTime}
                  </span>
                  <h3 className="text-sm font-black text-brand-dark leading-snug line-clamp-2 hover:text-brand-red cursor-pointer transition uppercase">
                    <a
                      data-spa="true"
                      href={insightPath(post.slug)}
                      onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openArticle(post); }}
                      className="no-underline text-inherit"
                    >
                      {post.title}
                    </a>
                  </h3>
                  <p className="text-slate-500 text-[11px] font-semibold leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>
              </div>

              <div className="p-5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-400 mt-auto">
                <span className="text-[10px] text-slate-650 font-black">{post.author.split(' (')[0]}</span>
                <a
                  data-spa="true"
                  href={insightPath(post.slug)}
                  onClick={e => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    openArticle(post);
                  }}
                  className="text-brand-red hover:text-brand-red-hover flex items-center gap-1 font-black uppercase tracking-wider text-[10px] cursor-pointer no-underline"
                >
                  Read article <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </motion.div>
          ))}

          {filteredPosts.length === 0 && (
            <div className="col-span-full py-16 text-center flex flex-col items-center gap-2">
              <BookOpen className="w-10 h-10 text-slate-300" />
              <span className="text-slate-700 font-black text-sm uppercase">No Intelligence Blueprints Found</span>
              <p className="text-slate-400 text-xs font-semibold">Try modifying your search or filter requirements to check broader topics.</p>
            </div>
          )}
        </div>
      </div>

      {/* Newsletter Subscription Card */}
      <div className="bg-gradient-to-br from-white to-[#FAF6EE] text-[#131316] rounded-2xl p-6 md:p-10 border border-[#ECE9E1] shadow-[0_10px_40px_rgba(19,19,22,0.06)] relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8">
        <div className="absolute top-0 right-0 w-48 h-48 bg-brand-red/10 rounded-full blur-3xl -z-10"></div>
        
        <div className="flex-1 flex flex-col gap-2">
          <span className="text-[10px] font-black uppercase text-[#B51632] tracking-widest flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#E4002E]" /> Axi Daily Briefings
          </span>
          <h3 className="text-xl md:text-2xl font-black text-[#131316] uppercase tracking-tight">
            Institutional intelligence in your inbox
          </h3>
          <p className="text-xs text-slate-600 font-semibold leading-relaxed max-w-lg mt-0.5">
            Subscribe to our weekly research briefs. We deliver precise mathematical spreads, technical charts, ECB/FED decisions, and trading psychology keys directly to you.
          </p>
        </div>

        <form onSubmit={handleSubscribe} className="w-full md:max-w-md shrink-0 flex flex-col gap-2.5 font-semibold text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              type="email"
              placeholder="e.g. trader@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="bg-white border border-[#ECE9E1] focus:border-[#E4002E] rounded-xl px-4 py-3 text-sm text-[#131316] focus:outline-none w-full min-w-0 sm:w-auto flex-1 basis-full sm:basis-0"
            />
            <button
              type="submit"
              className="bg-[#E4002E] hover:bg-[#B51632] text-white px-5 py-3 font-black uppercase rounded-xl shadow-[0_8px_20px_rgba(228,0,46,0.25)] cursor-pointer shrink-0"
            >
              Brief Me
            </button>
          </div>
          <p className="text-[9px] text-slate-500 leading-normal">
            By registering, you agree to receive Axi financial communications. You are free to withdraw or opt-out securely at any point.
          </p>
        </form>
      </div>

      </div>

    </div>

  );
}
