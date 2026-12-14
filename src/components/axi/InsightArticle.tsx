import { ArrowLeft, ArrowRight, Calendar, Clock, Share2, Mail } from 'lucide-react';
import { insightBySlug, INSIGHT_POSTS, type InsightPost } from '../../config/insights';
import { insightPath, insightCategoryPath } from '../../config/publicRoutes';
import { useState } from 'react';

/*
 * One article at its own URL: /insights/<slug>.
 *
 * Replaces the modal reader. An article that only exists inside a dialog has
 * no address — it cannot be shared, linked from a campaign, bookmarked or
 * indexed. Axi publishes every post at /int/blog/<category>/<slug>; this is
 * the equivalent, and it also links the category and related posts so the
 * article page is part of the site rather than a dead end.
 */
export default function InsightArticle({
  slug,
  showToast,
  navigate,
}: {
  slug: string;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  navigate: (path: string) => void;
}) {
  const post = insightBySlug(slug);
  const [copied, setCopied] = useState(false);

  const go = (path: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(path);
  };

  if (!post) {
    return (
      <div className="site-editorial-page insight-article-page">
        <div className="home-shell reference-band">
          <p className="home-kicker"><span aria-hidden="true">/// </span>INSIGHTS</p>
          <h1 className="home-heading">Article not found</h1>
          <p className="reference-lede">That insight is no longer available. Browse the latest market analysis instead.</p>
          <a className="home-button home-button-primary" data-spa="true" href="/insights" onClick={go('/insights')}>
            All insights <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const related = INSIGHT_POSTS
    .filter(p => p.slug !== post.slug && p.category === post.category)
    .concat(INSIGHT_POSTS.filter(p => p.slug !== post.slug && p.category !== post.category))
    .slice(0, 3);

  const share = async () => {
    const url = `${window.location.origin}${insightPath(post.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        showToast?.('Article link copied to clipboard.', 'success');
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user dismissed the share sheet */
    }
  };

  return (
    <article className="site-editorial-page insight-article-page">
      <header className="home-shell insight-article-head">
        <a className="insight-article-back" data-spa="true" href="/insights" onClick={go('/insights')}>
          <ArrowLeft size={15} aria-hidden="true" /> All insights
        </a>
        <p className="home-kicker"><span aria-hidden="true">/// </span>{post.category.toUpperCase()}</p>
        <h1 className="insight-article-title">{post.title}</h1>
        <p className="insight-article-lede">{post.excerpt}</p>
        <div className="insight-article-meta">
          <span className="insight-article-author">{post.author}</span>
          <span><Calendar size={13} aria-hidden="true" /> {post.date}</span>
          <span><Clock size={13} aria-hidden="true" /> {post.readTime}</span>
          <button type="button" className="insight-article-share" onClick={share}>
            <Share2 size={13} aria-hidden="true" /> {copied ? 'Link copied' : 'Share'}
          </button>
        </div>
      </header>

      <figure className="home-shell insight-article-figure">
        <img
          src={post.image}
          alt={post.title}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      </figure>

      <div className="home-shell insight-article-body">
        {post.body.map((paragraph, i) => (
          <p key={i} className={i === post.body.length - 1 ? 'insight-article-disclaimer' : undefined}>
            {paragraph}
          </p>
        ))}

        <div className="insight-article-cta reference-cut">
          <div>
            <span className="home-kicker">Axi Daily Briefings</span>
            <h2>Get analysis like this by email</h2>
            <p>Market read, technical levels and macro releases, delivered to your inbox.</p>
          </div>
          <a className="home-button home-button-primary" data-spa="true" href={insightCategoryPath(post.category)} onClick={go(insightCategoryPath(post.category))}>
            More {post.category} <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>KEEP READING</p>
        <h2 className="home-heading">Related insights</h2>
        <div className="insight-related-grid">
          {related.map(r => (
            <a
              key={r.slug}
              className="insight-related-card reference-cut" data-spa="true"
              href={insightPath(r.slug)}
              onClick={go(insightPath(r.slug))}
            >
              <img src={r.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
              <div>
                <span className="insight-related-cat">{r.category}</span>
                <h3>{r.title}</h3>
                <span className="insight-related-meta"><Clock size={12} aria-hidden="true" /> {r.readTime}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </article>
  );
}
