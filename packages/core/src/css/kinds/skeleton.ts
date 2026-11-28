import { css as shimmerFrames } from '../keyframes/shimmer.js';
import { css as responseShimmerFrames } from '../keyframes/response-shimmer.js';
import { css as chatTypingFrames } from '../keyframes/chat-typing.js';
import { css as tileDevelopFrames } from '../keyframes/tile-develop.js';
import { scanBeamFrames, extractTokenFrames } from '../keyframes/scan-extract.js';

export const skeletonCss = `
.wavelo--skeleton{display:block;width:var(--wavelo-width,var(--wavelo-size,2.5rem));height:var(--wavelo-height,var(--wavelo-size,2.5rem));border-radius:var(--wavelo-radius,.4rem);background:linear-gradient(90deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base));background-size:200% 100%;animation:wavelo-shimmer var(--wavelo-duration,1s) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-card,.wavelo--skeleton-table,.wavelo--skeleton-dashboard{display:grid;grid-template-columns:minmax(0,1fr);align-content:center;gap:var(--wavelo-gap,6px);padding:8px;width:var(--wavelo-width,var(--wavelo-size,10rem));height:var(--wavelo-height,var(--wavelo-size,6rem));background:var(--wavelo-background,transparent);border-radius:var(--wavelo-radius,8px);animation:none}
.wavelo--skeleton-card .wavelo__part,.wavelo--skeleton-table .wavelo__part,.wavelo--skeleton-dashboard .wavelo__part{display:block;width:100%;height:8px;border-radius:var(--wavelo-radius,4px);background:linear-gradient(90deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base));background-size:200% 100%;animation:wavelo-shimmer var(--wavelo-duration,1s) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-card .wavelo__part:first-child{width:48px;height:48px;border-radius:50%}
.wavelo--skeleton-card .wavelo__part:nth-child(2){width:85%}
.wavelo--skeleton-card .wavelo__part:nth-child(3){width:65%}
.wavelo--skeleton-table .wavelo__part:nth-child(odd){width:92%}
.wavelo--skeleton-table .wavelo__part:nth-child(even){width:70%}
.wavelo--skeleton-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}
.wavelo--skeleton-dashboard .wavelo__part{height:20px}
.wavelo--skeleton-dashboard .wavelo__part:nth-child(1){grid-column:span 2;height:10px}
.wavelo--skeleton-avatar{border-radius:50%}
.wavelo--skeleton-line{width:var(--wavelo-width,var(--wavelo-size,10rem));height:var(--wavelo-height,.75rem);border-radius:var(--wavelo-radius,.2rem)}
/* "inline" puts a placeholder on the text line: the box becomes inline-level, and a
   line defaults to text metrics rather than a paragraph block. */
.wavelo--skeleton.wavelo-inline{display:inline-block}
.wavelo--skeleton-card.wavelo-inline,.wavelo--skeleton-table.wavelo-inline,.wavelo--skeleton-dashboard.wavelo-inline{display:inline-grid}
.wavelo--skeleton-line.wavelo-inline{width:var(--wavelo-width,var(--wavelo-size,6em));height:var(--wavelo-height,1em)}
.wavelo--image-placeholder{position:relative;display:flex;align-items:center;justify-content:center;width:var(--wavelo-width,var(--wavelo-size,10rem));height:var(--wavelo-height,var(--wavelo-size,7.5rem));background:linear-gradient(110deg,var(--wavelo-skeleton-base) 30%,var(--wavelo-skeleton-highlight) 45%,var(--wavelo-skeleton-base) 60%);background-size:250% 100%}
.wavelo--image-placeholder:before{content:"";position:absolute;width:32px;height:32px;opacity:.35;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2' ry='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpolyline points='21 15 16 10 5 21'/%3E%3C/svg%3E") no-repeat center/contain;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2' ry='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpolyline points='21 15 16 10 5 21'/%3E%3C/svg%3E") no-repeat center/contain}
/* A counted line is a stack of tracks rather than one painted box, so the element
   stops painting and each track shimmers on its own; the last one is short, because
   that is how a block of text ends. */
.wavelo--skeleton.wavelo-stacked{display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:min-content;gap:var(--wavelo-gap,.5rem);height:auto;background:transparent;animation:none}
.wavelo--skeleton.wavelo-stacked .wavelo__part{display:block;width:100%;height:var(--wavelo-height,.75rem);border-radius:var(--wavelo-radius,.2rem);background:linear-gradient(90deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base));background-size:200% 100%;animation:wavelo-shimmer var(--wavelo-duration,1s) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-line.wavelo-stacked .wavelo__part:last-child{width:65%}
.wavelo--skeleton.wavelo-stacked.wavelo-inline{display:inline-grid}
/* A response card keeps its surface still while three text lines shimmer one after
   another, so the motion reads as tokens arriving rather than one panel flashing. */
.wavelo--ai-shimmer{display:flex;flex-direction:column;justify-content:center;gap:calc(var(--wavelo-size,2.5rem) * .14);width:var(--wavelo-width,var(--wavelo-size,12rem));height:var(--wavelo-height,var(--wavelo-size,3.5rem));padding:calc(var(--wavelo-size,2.5rem) * .3);border-radius:var(--wavelo-radius,.75rem);border:1px solid color-mix(in srgb,currentColor 10%,transparent);box-shadow:0 4px 16px -2px color-mix(in srgb,#818cf8 12%,transparent);background:color-mix(in srgb,var(--wavelo-skeleton-base) 82%,transparent);animation:none;overflow:hidden}
.wavelo--ai-shimmer.wavelo-inline{display:inline-flex}
.wavelo--ai-shimmer .wavelo__part{display:block;flex:none;width:92%;height:calc(var(--wavelo-size,2.5rem) * .12);border-radius:var(--wavelo-radius,999px);background:linear-gradient(100deg,var(--wavelo-skeleton-base) 20%,var(--wavelo-skeleton-highlight) 45%,color-mix(in srgb,#818cf8 35%,#fff) 50%,var(--wavelo-skeleton-base) 80%);background-size:250% 100%;animation:wavelo-response-shimmer calc(var(--wavelo-duration,1s) * 1.6) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--ai-shimmer .wavelo__part:nth-child(2){width:78%;animation-delay:calc(var(--wavelo-duration,1s) * .22)}
.wavelo--ai-shimmer .wavelo__part:nth-child(3){width:60%;animation-delay:calc(var(--wavelo-duration,1s) * .44)}
/* Composite placeholders: the element stops painting and becomes the grid of tracks
   the screen it stands in for is made of. Each one keeps the shimmer on its tracks. */
.wavelo--skeleton-inbox,.wavelo--skeleton-chat,.wavelo--skeleton-code,.wavelo--skeleton-metric{display:grid;align-content:center;padding:8px;width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto;background:transparent;animation:none;gap:var(--wavelo-gap,8px)}
.wavelo--skeleton-inbox .wavelo__part,.wavelo--skeleton-chat .wavelo__part,.wavelo--skeleton-code .wavelo__part,.wavelo--skeleton-metric .wavelo__part{height:10px;border-radius:var(--wavelo-radius,4px);background:linear-gradient(90deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base));background-size:200% 100%;animation:wavelo-shimmer var(--wavelo-duration,1s) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-inbox.wavelo-inline,.wavelo--skeleton-chat.wavelo-inline,.wavelo--skeleton-code.wavelo-inline,.wavelo--skeleton-metric.wavelo-inline{display:inline-grid}
/* An inbox row is an avatar and the start of its subject, repeated. */
.wavelo--skeleton-inbox{grid-template-columns:44px minmax(0,1fr)}
.wavelo--skeleton-inbox .wavelo__part:nth-child(odd){width:100%;height:44px;border-radius:50%}
.wavelo--skeleton-inbox .wavelo__part:nth-child(even){width:78%;align-self:center}
.wavelo--skeleton-inbox .wavelo__part:nth-child(4n){width:52%}
/* A thread: answers sit left, questions sit right, and the newest bubble lifts while
   the reply is still being written. */
.wavelo--skeleton-chat{grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,10px)}
.wavelo--skeleton-chat .wavelo__part{width:62%;height:28px;border-radius:14px;justify-self:start}
.wavelo--skeleton-chat .wavelo__part:nth-child(odd){border-bottom-right-radius:var(--wavelo-radius,4px)}
.wavelo--skeleton-chat .wavelo__part:nth-child(even){width:76%;justify-self:end;border-bottom-left-radius:var(--wavelo-radius,4px)}
.wavelo--skeleton-chat .wavelo__part:last-child{animation:wavelo-chat-typing calc(var(--wavelo-duration,1s) * 1.4) var(--wavelo-ease,ease-in-out) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
/* Code: a numbered gutter down the left, lines of uneven width, and a last line that
   ends short because a block of code ends mid-line. */
.wavelo--skeleton-code{counter-reset:code-line;grid-template-columns:minmax(0,1fr);position:relative}
.wavelo--skeleton-code:before{content:"";position:absolute;top:8px;bottom:8px;left:8px;width:22px;border-radius:var(--wavelo-radius,4px);background:var(--wavelo-skeleton-base)}
.wavelo--skeleton-code .wavelo__part{position:relative;counter-increment:code-line;width:calc(100% - 30px);margin-left:30px}
.wavelo--skeleton-code .wavelo__part:before{content:counter(code-line);position:absolute;left:-30px;width:22px;text-align:center;font:8px/10px monospace;color:currentColor;opacity:.65}
.wavelo--skeleton-code .wavelo__part:nth-child(3n){width:64%}
.wavelo--skeleton-code .wavelo__part:last-child{width:42%}
/* A metric card: the number, its label, then the trend chip. */
.wavelo--skeleton-metric{grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,10px)}
.wavelo--skeleton-metric .wavelo__part:nth-child(1){width:56%;height:32px}
.wavelo--skeleton-metric .wavelo__part:nth-child(2){width:78%;height:12px}
.wavelo--skeleton-metric .wavelo__part:nth-child(3){width:26%;height:12px;border-radius:999px}
/* Specialized Skeletons: E-Commerce, Analytics & Dashboards, SaaS & Productivity */
.wavelo--skeleton-product-card,.wavelo--skeleton-product-page,.wavelo--skeleton-cart,.wavelo--skeleton-review,.wavelo--skeleton-chart-bar,.wavelo--skeleton-chart-line,.wavelo--skeleton-chart-donut,.wavelo--skeleton-data-table,.wavelo--skeleton-kanban,.wavelo--skeleton-timeline,.wavelo--skeleton-calendar,.wavelo--skeleton-sidebar,.wavelo--skeleton-notification,.wavelo--skeleton-command,.wavelo--skeleton-feed,.wavelo--skeleton-filter-panel,.wavelo--skeleton-map,.wavelo--page-skeleton{background:transparent;animation:none;padding:8px}
.wavelo--skeleton-product-card .wavelo__part,.wavelo--skeleton-product-page .wavelo__part,.wavelo--skeleton-cart .wavelo__part,.wavelo--skeleton-review .wavelo__part,.wavelo--skeleton-chart-bar .wavelo__part,.wavelo--skeleton-chart-line .wavelo__part,.wavelo--skeleton-chart-donut .wavelo__part,.wavelo--skeleton-data-table .wavelo__part,.wavelo--skeleton-kanban .wavelo__part,.wavelo--skeleton-timeline .wavelo__part,.wavelo--skeleton-calendar .wavelo__part,.wavelo--skeleton-sidebar .wavelo__part,.wavelo--skeleton-notification .wavelo__part,.wavelo--skeleton-command .wavelo__part,.wavelo--skeleton-feed .wavelo__part,.wavelo--skeleton-filter-panel .wavelo__part,.wavelo--skeleton-map .wavelo__part,.wavelo--page-skeleton .wavelo__part{display:block;border-radius:var(--wavelo-radius,4px);background:linear-gradient(90deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base));background-size:200% 100%;animation:wavelo-shimmer var(--wavelo-duration,1s) var(--wavelo-ease,linear) infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-product-card.wavelo-inline,.wavelo--skeleton-product-page.wavelo-inline,.wavelo--skeleton-cart.wavelo-inline,.wavelo--skeleton-review.wavelo-inline,.wavelo--skeleton-chart-line.wavelo-inline,.wavelo--skeleton-chart-donut.wavelo-inline,.wavelo--skeleton-data-table.wavelo-inline,.wavelo--skeleton-kanban.wavelo-inline,.wavelo--skeleton-timeline.wavelo-inline,.wavelo--skeleton-calendar.wavelo-inline,.wavelo--skeleton-sidebar.wavelo-inline,.wavelo--skeleton-notification.wavelo-inline,.wavelo--skeleton-command.wavelo-inline,.wavelo--skeleton-feed.wavelo-inline,.wavelo--skeleton-filter-panel.wavelo-inline,.wavelo--page-skeleton.wavelo-inline{display:inline-grid}
.wavelo--skeleton-map.wavelo-inline{display:inline-block}
.wavelo--skeleton-chart-bar.wavelo-inline{display:inline-flex}
.wavelo--skeleton-product-card{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,6px);width:var(--wavelo-width,var(--wavelo-size,10rem));height:auto}
.wavelo--skeleton-product-card .wavelo__part:nth-child(1){width:100%;height:64px;border-radius:var(--wavelo-radius,6px)}
.wavelo--skeleton-product-card .wavelo__part:nth-child(2){width:88%;height:10px}
.wavelo--skeleton-product-card .wavelo__part:nth-child(3){width:45%;height:10px}
.wavelo--skeleton-product-card .wavelo__part:nth-child(4){width:100%;height:22px;border-radius:var(--wavelo-radius,4px);margin-top:2px}
.wavelo--skeleton-product-page{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:var(--wavelo-gap,8px);width:var(--wavelo-width,var(--wavelo-size,16rem));height:auto}
.wavelo--skeleton-product-page .wavelo__part:nth-child(1){grid-row:span 4;width:100%;height:100%;min-height:80px;border-radius:var(--wavelo-radius,6px)}
.wavelo--skeleton-product-page .wavelo__part:nth-child(2){width:50%;height:8px}
.wavelo--skeleton-product-page .wavelo__part:nth-child(3){width:92%;height:14px}
.wavelo--skeleton-product-page .wavelo__part:nth-child(4){width:60%;height:10px}
.wavelo--skeleton-product-page .wavelo__part:nth-child(5){width:100%;height:24px;border-radius:var(--wavelo-radius,4px)}
.wavelo--skeleton-cart{display:grid;grid-template-columns:44px minmax(0,1fr) 36px;gap:var(--wavelo-gap,6px) 8px;align-items:center;width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-cart .wavelo__part:nth-child(1){grid-row:span 2;width:44px;height:44px;border-radius:var(--wavelo-radius,4px)}
.wavelo--skeleton-cart .wavelo__part:nth-child(2){grid-column:2;width:82%;height:10px}
.wavelo--skeleton-cart .wavelo__part:nth-child(3){grid-column:2;width:48%;height:14px;border-radius:999px}
.wavelo--skeleton-cart .wavelo__part:nth-child(4){grid-row:span 2;grid-column:3;width:100%;height:12px}
.wavelo--skeleton-review{display:grid;grid-template-columns:36px minmax(0,1fr);gap:var(--wavelo-gap,6px) 8px;align-items:center;width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-review .wavelo__part:nth-child(1){width:36px;height:36px;border-radius:50%}
.wavelo--skeleton-review .wavelo__part:nth-child(2){width:65%;height:10px}
.wavelo--skeleton-review .wavelo__part:nth-child(3){grid-column:span 2;width:100%;height:9px}
.wavelo--skeleton-review .wavelo__part:nth-child(4){grid-column:span 2;width:72%;height:9px}
.wavelo--skeleton-chart-bar{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--wavelo-gap,6px);width:var(--wavelo-width,var(--wavelo-size,11rem));height:var(--wavelo-height,var(--wavelo-size,5rem))}
.wavelo--skeleton-chart-bar .wavelo__part{flex:1;border-radius:var(--wavelo-radius,3px) var(--wavelo-radius,3px) 0 0}
.wavelo--skeleton-chart-bar .wavelo__part:nth-child(1){height:40%}
.wavelo--skeleton-chart-bar .wavelo__part:nth-child(2){height:75%}
.wavelo--skeleton-chart-bar .wavelo__part:nth-child(3){height:30%}
.wavelo--skeleton-chart-bar .wavelo__part:nth-child(4){height:90%}
.wavelo--skeleton-chart-bar .wavelo__part:nth-child(5){height:55%}
.wavelo--skeleton-chart-line{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;gap:var(--wavelo-gap,6px);width:var(--wavelo-width,var(--wavelo-size,11rem));height:var(--wavelo-height,var(--wavelo-size,5rem));position:relative}
.wavelo--skeleton-chart-line:before{content:"";position:absolute;left:8px;right:8px;bottom:8px;height:1px;background:var(--wavelo-skeleton-base)}
.wavelo--skeleton-chart-line .wavelo__part{height:4px;border-radius:2px;transform-origin:bottom left}
.wavelo--skeleton-chart-line .wavelo__part:nth-child(1){margin-bottom:12px;transform:rotate(-18deg)}
.wavelo--skeleton-chart-line .wavelo__part:nth-child(2){margin-bottom:28px;transform:rotate(12deg)}
.wavelo--skeleton-chart-line .wavelo__part:nth-child(3){margin-bottom:18px;transform:rotate(-22deg)}
.wavelo--skeleton-chart-line .wavelo__part:nth-child(4){margin-bottom:34px;transform:rotate(8deg)}
.wavelo--skeleton-chart-donut{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;gap:var(--wavelo-gap,10px);width:var(--wavelo-width,var(--wavelo-size,11rem));height:var(--wavelo-height,var(--wavelo-size,4.5rem))}
.wavelo--skeleton-chart-donut .wavelo__part:nth-child(1){width:52px;height:52px;border-radius:50%;-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px));mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px))}
.wavelo--skeleton-chart-donut .wavelo__part:nth-child(2){width:85%;height:10px}
.wavelo--skeleton-chart-donut .wavelo__part:nth-child(3){width:60%;height:10px}
.wavelo--skeleton-data-table{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,6px);width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-data-table .wavelo__part:nth-child(1){width:100%;height:14px;border-radius:var(--wavelo-radius,4px)}
.wavelo--skeleton-data-table .wavelo__part:nth-child(2){width:94%;height:8px}
.wavelo--skeleton-data-table .wavelo__part:nth-child(3){width:78%;height:8px}
.wavelo--skeleton-data-table .wavelo__part:nth-child(4){width:88%;height:8px}
.wavelo--skeleton-data-table .wavelo__part:nth-child(5){width:82%;height:8px}
.wavelo--skeleton-data-table .wavelo__part:nth-child(6){width:36%;height:10px;justify-self:end;border-radius:999px}
.wavelo--skeleton-kanban{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--wavelo-gap,6px);width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-kanban .wavelo__part:nth-child(1){height:32px}
.wavelo--skeleton-kanban .wavelo__part:nth-child(2){height:22px}
.wavelo--skeleton-kanban .wavelo__part:nth-child(3){height:44px}
.wavelo--skeleton-kanban .wavelo__part:nth-child(4){height:26px}
.wavelo--skeleton-kanban .wavelo__part:nth-child(5){height:36px}
.wavelo--skeleton-kanban .wavelo__part:nth-child(6){height:18px}
.wavelo--skeleton-timeline{display:grid;grid-template-columns:14px minmax(0,1fr);gap:var(--wavelo-gap,8px) 10px;align-items:center;width:var(--wavelo-width,var(--wavelo-size,12rem));position:relative}
.wavelo--skeleton-timeline:before{content:"";position:absolute;top:10px;bottom:10px;left:14px;width:2px;background:var(--wavelo-skeleton-base)}
.wavelo--skeleton-timeline .wavelo__part:nth-child(odd){width:14px;height:14px;border-radius:50%}
.wavelo--skeleton-timeline .wavelo__part:nth-child(even){width:84%;height:11px}
.wavelo--skeleton-timeline .wavelo__part:nth-child(4){width:62%}
.wavelo--skeleton-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:var(--wavelo-gap,4px);width:var(--wavelo-width,var(--wavelo-size,13rem));height:auto}
.wavelo--skeleton-calendar .wavelo__part{height:24px;border-radius:var(--wavelo-radius,3px)}
.wavelo--skeleton-calendar .wavelo__part:nth-child(3){border-radius:50%}
.wavelo--skeleton-sidebar{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,8px);width:var(--wavelo-width,var(--wavelo-size,10rem));height:var(--wavelo-height,var(--wavelo-size,12rem));align-content:space-between}
.wavelo--skeleton-sidebar .wavelo__part:nth-child(1){width:45%;height:22px;border-radius:var(--wavelo-radius,4px);margin-bottom:6px}
.wavelo--skeleton-sidebar .wavelo__part:nth-child(2){width:90%;height:12px}
.wavelo--skeleton-sidebar .wavelo__part:nth-child(3){width:80%;height:12px}
.wavelo--skeleton-sidebar .wavelo__part:nth-child(4){width:85%;height:12px}
.wavelo--skeleton-sidebar .wavelo__part:nth-child(5){width:100%;height:28px;border-radius:var(--wavelo-radius,6px);margin-top:10px}
.wavelo--skeleton-notification{display:grid;grid-template-columns:32px minmax(0,1fr);gap:var(--wavelo-gap,6px) 10px;align-items:center;width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-notification .wavelo__part:nth-child(1){grid-row:span 2;width:32px;height:32px;border-radius:50%;align-self:start}
.wavelo--skeleton-notification .wavelo__part:nth-child(2){width:65%;height:12px}
.wavelo--skeleton-notification .wavelo__part:nth-child(3){grid-column:2;width:95%;height:9px}
.wavelo--skeleton-notification .wavelo__part:nth-child(4){grid-column:span 2;width:80%;height:9px}
.wavelo--skeleton-command{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,6px);padding:8px;width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto;border:1px solid var(--wavelo-skeleton-highlight);border-radius:var(--wavelo-radius,8px)}
.wavelo--skeleton-command .wavelo__part:nth-child(1){width:100%;height:26px;border-radius:var(--wavelo-radius,4px);margin-bottom:4px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);box-shadow:inset 0 1px 3px rgba(0,0,0,.15)}
.wavelo--skeleton-command .wavelo__part:nth-child(2){width:88%;height:12px}
.wavelo--skeleton-command .wavelo__part:nth-child(3){width:72%;height:12px}
.wavelo--skeleton-command .wavelo__part:nth-child(4){width:94%;height:12px}
.wavelo--skeleton-command .wavelo__part:nth-child(5){width:60%;height:12px}
.wavelo--skeleton-feed{display:grid;grid-template-columns:minmax(0,1fr);gap:calc(var(--wavelo-gap,6px) * 2);width:var(--wavelo-width,var(--wavelo-size,14rem));height:auto}
.wavelo--skeleton-feed>.wavelo__group{display:grid;grid-template-columns:36px minmax(0,1fr);gap:var(--wavelo-gap,6px) 10px;align-items:center;min-width:0}
.wavelo--skeleton-feed>.wavelo__group>.wavelo__part:nth-child(1){width:36px;height:36px;border-radius:50%}
.wavelo--skeleton-feed>.wavelo__group>.wavelo__part:nth-child(2){width:55%;height:12px}
.wavelo--skeleton-feed>.wavelo__group>.wavelo__part:nth-child(3){grid-column:span 2;width:96%;height:2.5rem}
.wavelo--skeleton-feed>.wavelo__group>.wavelo__part:nth-child(4){grid-column:span 2;width:100%;height:64px;border-radius:var(--wavelo-radius,6px)}
.wavelo--skeleton-feed>.wavelo__group>.wavelo__part:nth-child(5){grid-column:span 2;width:45%;height:12px;border-radius:999px}
.wavelo--skeleton-filter-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--wavelo-gap,8px);width:var(--wavelo-width,var(--wavelo-size,11rem));height:auto}
.wavelo--skeleton-filter-panel .wavelo__part:nth-child(1){width:50%;height:14px}
.wavelo--skeleton-filter-panel .wavelo__part:nth-child(2){width:88%;height:18px;border-radius:999px}
.wavelo--skeleton-filter-panel .wavelo__part:nth-child(3){width:78%;height:11px}
.wavelo--skeleton-filter-panel .wavelo__part:nth-child(4){width:65%;height:11px}
.wavelo--skeleton-filter-panel .wavelo__part:nth-child(5){width:100%;height:8px;border-radius:4px;margin-top:4px}
.wavelo--skeleton-map{display:block;position:relative;width:var(--wavelo-width,var(--wavelo-size,14rem));height:var(--wavelo-height,var(--wavelo-size,8rem));border-radius:var(--wavelo-radius,8px);overflow:hidden}
.wavelo--skeleton-map .wavelo__part:nth-child(1){width:100%;height:100%;border-radius:var(--wavelo-radius,6px)}
.wavelo--skeleton-map:after{content:"";position:absolute;left:38%;top:38%;width:34%;height:26%;background:currentColor;opacity:.4;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='M0 0 H28 V50 H70 V100 H100' fill='none' stroke='%23000' stroke-width='6'/%3E%3C/svg%3E") center/100% 100% no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='M0 0 H28 V50 H70 V100 H100' fill='none' stroke='%23000' stroke-width='6'/%3E%3C/svg%3E") center/100% 100% no-repeat}
.wavelo--skeleton-map .wavelo__part:nth-child(2){position:absolute;left:35%;top:30%;width:16px;height:16px;border-radius:50% 50% 50% 0;transform:rotate(-45deg)}
.wavelo--skeleton-map .wavelo__part:nth-child(3){position:absolute;left:68%;top:55%;width:14px;height:14px;border-radius:50% 50% 50% 0;transform:rotate(-45deg)}
.wavelo--skeleton-map .wavelo__part:nth-child(4){position:absolute;right:14px;top:14px;width:16px;height:32px;border-radius:var(--wavelo-radius,4px)}
.wavelo--page-skeleton{display:grid;grid-template-columns:28% minmax(0,1fr);grid-template-rows:22px repeat(2,minmax(0,1fr));gap:var(--wavelo-gap,8px);width:var(--wavelo-width,var(--wavelo-size,16rem));height:var(--wavelo-height,var(--wavelo-size,10rem))}
.wavelo--page-skeleton .wavelo__part:nth-child(1){grid-column:span 2;width:100%;height:22px}
.wavelo--page-skeleton .wavelo__part:nth-child(2){grid-row:span 2;width:100%;height:100%;min-height:60px}
.wavelo--page-skeleton .wavelo__part:nth-child(3){width:85%;height:16px;margin-top:2px}
.wavelo--page-skeleton .wavelo__part:nth-child(4){width:95%;height:26px}
.wavelo--page-skeleton .wavelo__part:nth-child(5){width:70%;height:22px}
.wavelo--ai-image-develop{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:var(--wavelo-gap,3px);width:var(--wavelo-width,var(--wavelo-size,7.5rem));height:var(--wavelo-height,var(--wavelo-size,7.5rem));aspect-ratio:1/1;padding:4px;border-radius:var(--wavelo-radius,8px);border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:var(--wavelo-background,color-mix(in srgb,var(--wavelo-skeleton-base) 40%,transparent));overflow:hidden;animation:none}
.wavelo--ai-image-develop .wavelo__part{display:block;width:100%;height:100%;border-radius:calc(var(--wavelo-radius,8px)*.4);background:linear-gradient(135deg,var(--wavelo-skeleton-base),var(--wavelo-skeleton-highlight));animation:wavelo-tile-develop var(--wavelo-duration,2.2s) ease-in-out infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:opacity .25s ease,transform .25s ease}
.wavelo--ai-image-develop .wavelo__part:nth-child(1){animation-delay:calc(var(--wavelo-duration,2.2s)*-.15)}
.wavelo--ai-image-develop .wavelo__part:nth-child(2){animation-delay:calc(var(--wavelo-duration,2.2s)*-.55)}
.wavelo--ai-image-develop .wavelo__part:nth-child(3){animation-delay:calc(var(--wavelo-duration,2.2s)*-.3)}
.wavelo--ai-image-develop .wavelo__part:nth-child(4){animation-delay:calc(var(--wavelo-duration,2.2s)*-.7)}
.wavelo--ai-image-develop .wavelo__part:nth-child(5){animation-delay:0s;background:linear-gradient(135deg,color-mix(in srgb,currentColor 16%,var(--wavelo-skeleton-base)),var(--wavelo-skeleton-highlight))}
.wavelo--ai-image-develop .wavelo__part:nth-child(6){animation-delay:calc(var(--wavelo-duration,2.2s)*-.85)}
.wavelo--ai-image-develop .wavelo__part:nth-child(7){animation-delay:calc(var(--wavelo-duration,2.2s)*-.4)}
.wavelo--ai-image-develop .wavelo__part:nth-child(8){animation-delay:calc(var(--wavelo-duration,2.2s)*-.1)}
.wavelo--ai-image-develop .wavelo__part:nth-child(9){animation-delay:calc(var(--wavelo-duration,2.2s)*-.65)}
.wavelo--ai-image-develop[data-wavelo-state]:not([data-wavelo-state="loading"]) .wavelo__part{animation:none}
.wavelo--ai-image-develop[data-wavelo-state="preview"] .wavelo__part{opacity:.18;transform:scale(.95)}
.wavelo--ai-image-develop[data-wavelo-state="preview"]{border-color:color-mix(in srgb,var(--wavelo-secondary-color,#818cf8) 60%,transparent);box-shadow:0 0 10px -2px color-mix(in srgb,var(--wavelo-secondary-color,#818cf8) 25%,transparent)}
.wavelo--ai-image-develop[data-wavelo-state="success"] .wavelo__part{opacity:0;transform:scale(1)}
.wavelo--ai-image-develop[data-wavelo-state="success"]{border-color:var(--wavelo-success-color,#22c55e)}
.wavelo--ai-image-develop:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]) .wavelo__part{opacity:.3;background:color-mix(in srgb,var(--wavelo-error-color,#ef4444) 30%,var(--wavelo-skeleton-base))}
.wavelo--ai-image-develop:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]){border-color:var(--wavelo-error-color,#ef4444)}
.wavelo--document-extract{display:inline-block;position:relative;width:var(--wavelo-width,var(--wavelo-size,8.5rem));height:var(--wavelo-height,var(--wavelo-size,5.5rem));padding:4px;border-radius:var(--wavelo-radius,8px);overflow:hidden;animation:none}
.wavelo--document-extract .wavelo__part:is(:nth-child(1),:nth-child(4)){position:absolute;top:4px;width:44%;height:calc(100% - 8px);border-radius:calc(var(--wavelo-radius,8px)*.5);transition:border-color .25s ease,background-color .25s ease}
.wavelo--document-extract .wavelo__part:nth-child(1){left:4px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:repeating-linear-gradient(180deg,var(--wavelo-skeleton-base) 0px,var(--wavelo-skeleton-base) 4px,transparent 4px,transparent 8px),linear-gradient(180deg,var(--wavelo-skeleton-highlight),var(--wavelo-skeleton-base))}
.wavelo--document-extract .wavelo__part:nth-child(2){position:absolute;left:6px;top:6px;width:calc(44% - 4px);height:2px;border-radius:1px;background:var(--wavelo-color,#6366f1);box-shadow:0 0 6px 1px var(--wavelo-color,#6366f1);z-index:2;animation:wavelo-scan-beam var(--wavelo-duration,2s) ease-in-out infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:opacity .25s ease,background-color .25s ease}
.wavelo--document-extract .wavelo__part:nth-child(3){position:absolute;left:47%;top:46%;width:6px;height:6px;border-radius:50%;background:var(--wavelo-secondary-color,#818cf8);box-shadow:0 0 4px 1px var(--wavelo-secondary-color,#818cf8);animation:wavelo-extract-token var(--wavelo-duration,2s) ease-in-out infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:opacity .25s ease}
.wavelo--document-extract .wavelo__part:nth-child(4){right:4px;border:1px dashed color-mix(in srgb,currentColor 16%,transparent);background:repeating-linear-gradient(180deg,var(--wavelo-skeleton-highlight) 0px,var(--wavelo-skeleton-highlight) 6px,transparent 6px,transparent 12px);animation:wavelo-pulse var(--wavelo-duration,2s) ease-in-out infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--document-extract[data-wavelo-state]:not([data-wavelo-state="loading"]) .wavelo__part{animation:none}
.wavelo--document-extract[data-wavelo-state="success"] .wavelo__part:nth-child(1){border-color:var(--wavelo-success-color,#22c55e)}
.wavelo--document-extract[data-wavelo-state="success"] .wavelo__part:is(:nth-child(2),:nth-child(3)){opacity:0}
.wavelo--document-extract[data-wavelo-state="success"] .wavelo__part:nth-child(4){border-color:var(--wavelo-success-color,#22c55e);border-style:solid;opacity:1;background-color:color-mix(in srgb,var(--wavelo-success-color,#22c55e) 12%,transparent)}
.wavelo--document-extract:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]) .wavelo__part:nth-child(1){border-color:var(--wavelo-error-color,#ef4444)}
.wavelo--document-extract:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]) .wavelo__part:nth-child(2){background:var(--wavelo-error-color,#ef4444);box-shadow:0 0 6px 1px var(--wavelo-error-color,#ef4444);opacity:1;top:50%;transform:translateY(0)}
.wavelo--document-extract:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]) .wavelo__part:nth-child(3){opacity:0}
.wavelo--document-extract:is([data-wavelo-state="error"],[data-wavelo-state="canceled"]) .wavelo__part:nth-child(4){border-color:var(--wavelo-error-color,#ef4444);opacity:.4}
.wavelo--skeleton-video-player{display:inline-block;position:relative;width:var(--wavelo-width,var(--wavelo-size,16rem));height:var(--wavelo-height,auto);aspect-ratio:16/9;padding:0;border-radius:var(--wavelo-radius,8px);overflow:hidden;background:var(--wavelo-background,transparent);animation:none}
.wavelo--skeleton-video-player .wavelo__part:nth-child(1){position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;border:1px solid color-mix(in srgb,currentColor 12%,transparent);background:linear-gradient(120deg,var(--wavelo-skeleton-base) 20%,var(--wavelo-skeleton-highlight) 35%,var(--wavelo-skeleton-base) 50%);background-size:250% 100%;animation:wavelo-shimmer var(--wavelo-duration,2s) linear infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:border-color .25s ease}
.wavelo--skeleton-video-player .wavelo__part:nth-child(2){position:absolute;left:calc(50% - 18px);top:calc(45% - 18px);width:36px;height:36px;border-radius:50%;background:color-mix(in srgb,currentColor 14%,var(--wavelo-skeleton-highlight));border:1.5px solid color-mix(in srgb,currentColor 24%,transparent);display:flex;align-items:center;justify-content:center;animation:wavelo-pulse var(--wavelo-duration,2s) ease-in-out infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:transform .25s ease,background-color .25s ease,border-color .25s ease}
.wavelo--skeleton-video-player .wavelo__part:nth-child(2)::before{content:"";display:block;width:0;height:0;margin-left:3px;border-style:solid;border-width:6px 0 6px 10px;border-color:transparent transparent transparent color-mix(in srgb,currentColor 60%,transparent);transition:border-color .25s ease}
.wavelo--skeleton-video-player .wavelo__part:nth-child(3){position:absolute;left:10px;right:10px;bottom:22px;height:3px;border-radius:2px;background:color-mix(in srgb,currentColor 18%,transparent);overflow:hidden}
.wavelo--skeleton-video-player .wavelo__part:nth-child(3)::before{content:"";display:block;width:35%;height:100%;border-radius:inherit;background:var(--wavelo-color,#6366f1);animation:wavelo-shimmer var(--wavelo-duration,2s) linear infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running)}
.wavelo--skeleton-video-player .wavelo__part:nth-child(4){position:absolute;left:10px;right:10px;bottom:8px;height:8px;border-radius:3px;background:repeating-linear-gradient(90deg,color-mix(in srgb,currentColor 22%,transparent) 0px,color-mix(in srgb,currentColor 22%,transparent) 16px,transparent 16px,transparent 24px);opacity:.75}
.wavelo--skeleton-video-player[data-wavelo-state]:not([data-wavelo-state="loading"]) .wavelo__part,.wavelo--skeleton-video-player[data-wavelo-state]:not([data-wavelo-state="loading"]) .wavelo__part::before{animation:none}
.wavelo--skeleton-video-player:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(1){border-color:var(--wavelo-success-color,#22c55e)}
.wavelo--skeleton-video-player:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(2){background:color-mix(in srgb,var(--wavelo-success-color,#22c55e) 20%,transparent);border-color:var(--wavelo-success-color,#22c55e);transform:scale(1.08)}
.wavelo--skeleton-video-player:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(2)::before{border-color:transparent transparent transparent var(--wavelo-success-color,#22c55e)}
.wavelo--skeleton-video-player:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(3)::before{width:100%;background:var(--wavelo-success-color,#22c55e)}
.wavelo--skeleton-video-player:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(1){border-color:var(--wavelo-error-color,#ef4444)}
.wavelo--skeleton-video-player:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(2){background:color-mix(in srgb,var(--wavelo-error-color,#ef4444) 20%,transparent);border-color:var(--wavelo-error-color,#ef4444)}
.wavelo--skeleton-video-player:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(2)::before{border-color:transparent transparent transparent var(--wavelo-error-color,#ef4444)}
.wavelo--skeleton-video-player:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(3)::before{width:0}
.wavelo--skeleton-document-viewer{display:inline-block;position:relative;width:var(--wavelo-width,var(--wavelo-size,12rem));height:var(--wavelo-height,var(--wavelo-size,9rem));padding:4px;border-radius:var(--wavelo-radius,8px);overflow:hidden;background:var(--wavelo-background,transparent);animation:none}
.wavelo--skeleton-document-viewer .wavelo__part:nth-child(1){position:absolute;left:4px;top:4px;width:calc(100% - 8px);height:14%;border-radius:calc(var(--wavelo-radius,8px)*.4);background:color-mix(in srgb,currentColor 12%,var(--wavelo-skeleton-base));border:1px solid color-mix(in srgb,currentColor 14%,transparent);transition:border-color .25s ease}
.wavelo--skeleton-document-viewer .wavelo__part:nth-child(1)::before{content:"";position:absolute;left:8px;top:calc(50% - 3px);width:40px;height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,currentColor 0 10px,transparent 10px 14px);opacity:.6}
.wavelo--skeleton-document-viewer .wavelo__part:nth-child(2){position:absolute;left:4px;top:calc(14% + 8px);width:22%;height:calc(86% - 12px);border-radius:calc(var(--wavelo-radius,8px)*.3);background:repeating-linear-gradient(180deg,var(--wavelo-skeleton-base) 0 20px,transparent 20px 24px);border:1px solid color-mix(in srgb,currentColor 10%,transparent);opacity:.85}
.wavelo--skeleton-document-viewer .wavelo__part:nth-child(3){position:absolute;left:calc(22% + 8px);top:calc(14% + 8px);width:calc(78% - 12px);height:calc(86% - 12px);border-radius:calc(var(--wavelo-radius,8px)*.3);border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:linear-gradient(120deg,var(--wavelo-skeleton-base) 20%,var(--wavelo-skeleton-highlight) 35%,var(--wavelo-skeleton-base) 50%);background-size:250% 100%;animation:wavelo-shimmer var(--wavelo-duration,2s) linear infinite var(--wavelo-direction,normal) var(--wavelo-play-state,running);transition:border-color .25s ease}
.wavelo--skeleton-document-viewer .wavelo__part:nth-child(4){position:absolute;left:calc(22% + 14px);top:calc(14% + 16px);width:calc(78% - 24px);height:calc(86% - 28px);border-radius:2px;background:repeating-linear-gradient(180deg,color-mix(in srgb,currentColor 25%,transparent) 0 5px,transparent 5px 11px);opacity:.75}
.wavelo--skeleton-document-viewer[data-wavelo-state]:not([data-wavelo-state="loading"]) .wavelo__part{animation:none}
.wavelo--skeleton-document-viewer:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(1){border-color:var(--wavelo-success-color,#22c55e)}
.wavelo--skeleton-document-viewer:is([data-wavelo-state="success"],[data-wavelo-state="ready"]) .wavelo__part:nth-child(3){border-color:var(--wavelo-success-color,#22c55e);background:color-mix(in srgb,var(--wavelo-success-color,#22c55e) 8%,var(--wavelo-skeleton-base))}
.wavelo--skeleton-document-viewer:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(1){border-color:var(--wavelo-error-color,#ef4444)}
.wavelo--skeleton-document-viewer:is([data-wavelo-state="error"],[data-wavelo-state="failed"]) .wavelo__part:nth-child(3){border-color:var(--wavelo-error-color,#ef4444);background:color-mix(in srgb,var(--wavelo-error-color,#ef4444) 10%,var(--wavelo-skeleton-base))}
${shimmerFrames}${responseShimmerFrames}${chatTypingFrames}${tileDevelopFrames}${scanBeamFrames}${extractTokenFrames}`;
