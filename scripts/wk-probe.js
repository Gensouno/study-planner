async ({next, event, edited, worker, restart}) => {
  const report = [location.href, navigator.userAgent]
  // WK may truncate long titles, so send the outcome and any error first.
  const finish = (outcome, ...details) => { document.title='WK-RESULT:'+[outcome, ...details, ...report].join(' | ') }
  window.saved=[]
  window.printRequests=0
  window.alert=message=>report.push('alert: '+message)
  const $ = s => document.querySelector(s)
  const pause = ms => new Promise(resolve=>setTimeout(resolve,ms))
  const check = (ok,label)=>{ if(!ok) throw Error(label); report.push(label) }
  const wait = async (fn,label) => {
    for(let start=Date.now();Date.now()-start<6000;) {const result=await fn(); if(result) return result; await pause(60)}
    throw Error('timeout: '+label)
  }
  const click = async (s,label=s) => {
    document.title='WK-STEP:'+label
    const el = await wait(()=>typeof s==='string'?$(s):s(),label)
    el.click()
    await pause(110)
  }
  const button = text => click(()=>[...document.querySelectorAll('button:not(:disabled)')].find(b=>b.textContent.trim()===text),text)
  const nav = text=>click(()=>[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes(text)),text)
  const read = () => new Promise((resolve,reject)=>{
    const req=indexedDB.open('study-planner-db')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const r=db.transaction('app').objectStore('app').get('local-tables:v1')
      r.onsuccess=()=>{db.close();resolve(r.result?.state)}
      r.onerror=()=>reject(r.error)
    }
  })
  try {
    await wait(()=>$('nav'),'启动')
    const welcome = $('.tutorial-offer-copy')?.closest('[role="dialog"]')
    if (welcome) {
      welcome.querySelector('button[aria-label="关闭"]').click()
      await wait(() => !$('.tutorial-offer-copy'), '关闭首次运行教程提示')
    }
    check(location.protocol==='tauri:' && !navigator.serviceWorker?.controller,'WK / local')
    check(document.title === '序进XUJIN', 'new window title')
    await wait(() => {
      const img = $('#planner-sidebar .brand-mark-xujin img')
      return img?.complete && img.naturalWidth === 192
    }, 'brand image')
    check($('.brand strong').textContent === '序进XUJIN', 'XUJIN in sidebar')
    const nativeCenter = () => parseFloat(document.documentElement.style.getPropertyValue('--mac-traffic-center'))
    const chromeAligned = () => {
      const toggle = $('.mac-sidebar-toggle').getBoundingClientRect()
      return Math.abs(toggle.top + toggle.height / 2 - nativeCenter()) < 1
    }
    await wait(chromeAligned, 'native controls align on startup')
    const startWidth = innerWidth
    document.title = 'WK-STEP:resize-native-window'
    await wait(() => innerWidth < startWidth && chromeAligned(), 'native controls align after resize')
    document.title = 'WK-STEP:restore-native-window'
    await wait(() => innerWidth === startWidth && chromeAligned(), 'native controls align after restore')
    const brandFits = () => {
      const title = $('.brand strong'), box = title.parentElement
      const {width, height} = $('.brand-mark-xujin img').getBoundingClientRect()
      // The square asset includes the 100px transparent margin on each side.
      return Math.abs(width - height) < 1 &&
        width * (824 / 1024) >= box.getBoundingClientRect().height &&
        title.scrollWidth <= title.clientWidth + 1
    }
    const sidebar = $('#planner-sidebar')
    check(!$('.sidebar a[href*="github.com"]') &&
      $('.sidebar-bottom [aria-label="设置"]') && !$('.sidebar > nav [aria-label="设置"]'), 'sidebar navigation')
    const toggle = $('.mac-sidebar-toggle')
    const resize = () => $('[role="separator"][aria-controls="planner-sidebar"]')
    const resizeKey = key => resize().dispatchEvent(new KeyboardEvent('keydown', {key, bubbles:true}))
    const collapsed = () => sidebar.hasAttribute('inert')
    const mainLeft = () => $('.main-area').getBoundingClientRect().left
    const settled = closed => closed
      ? Math.abs(mainLeft()) < 1 && getComputedStyle(sidebar).visibility === 'hidden'
      : Math.abs(mainLeft() - sidebar.getBoundingClientRect().width) < 1 &&
        Math.abs(sidebar.getBoundingClientRect().left) < 1
    // The hidden WK test window does not tick CSS animations. Sample and
    // finish the native transitions explicitly before testing interaction.
    const animations = () => {
      mainLeft() // Flush the new grid and transform styles.
      return [$('.mac-shell'), sidebar, toggle, $('.topbar')].flatMap(el => el.getAnimations())
    }
    const finishMotion = () => animations().forEach(animation => animation.finish())
    const setSidebar = async closed => {
      if (collapsed() !== closed) toggle.click()
      await wait(() => collapsed() === closed, 'sidebar state')
      finishMotion()
      await wait(() => settled(closed), closed ? 'sidebar closed' : 'sidebar open')
    }
    const widthAt = async width => {
      await wait(() => resize().getAttribute('aria-valuenow') === String(width), 'resize '+width)
      finishMotion()
      await wait(() => sidebar.offsetWidth === width, 'layout width '+width)
    }
    const sidebarBrand = () => $('#planner-sidebar .brand-xujin')
    const brandIconAbove = () => {
      const brand = sidebarBrand()
      return brand.dataset.layout === 'stacked' &&
        brand.querySelector('.brand-mark').getBoundingClientRect().bottom <=
        brand.querySelector('.brand-copy').getBoundingClientRect().top
    }
    const brandPanel = '.sidebar-appearance-settings'
    const chooseBrand = (name, value) => {
      const field = [...document.querySelectorAll(brandPanel + ' label.field')]
        .find(item => item.querySelector('span').textContent === name).querySelector('select')
      field.value = value
      field.dispatchEvent(new Event('change', {bubbles:true}))
    }
    if (restart) {
      check(collapsed() && settled(true) && toggle.getAttribute('aria-expanded') === 'false', 'sidebar collapse persisted')
      await setSidebar(false)
      check(brandFits(), 'logo larger than both text lines')
      check(sidebarBrand().dataset.layout === 'right', 'brand layout persisted')
      check(resize().getAttribute('aria-valuenow') === '328', 'sidebar width persisted')
      resize().dispatchEvent(new MouseEvent('dblclick', {bubbles: true}))
      await widthAt(184)
    } else {
      await setSidebar(false)
      await widthAt(184)
      check(!localStorage.getItem('study-planner:display:v1') &&
        document.documentElement.style.getPropertyValue('--ui-zoom') === '0.9', 'first-launch sidebar and zoom')
      check(brandIconAbove(), 'first launch puts logo above both names')
      const expandedLeft = mainLeft()
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      const checkMidpoint = async closed => {
        toggle.click()
        await wait(() => collapsed() === closed, 'animated sidebar state')
        if (!reduce) {
          const active = animations().filter(animation =>
            ['grid-template-columns', 'transform'].includes(animation.transitionProperty))
          check(active.length === 2, 'grid and sidebar transition')
          for (const animation of active) {
            animation.pause()
            animation.currentTime = 75
          }
          const left = mainLeft()
          check(left > 4 && left < expandedLeft - 4 &&
            Math.abs(sidebar.getBoundingClientRect().right - left) < 3, 'sidebar motion stays aligned')
        } else {
          check(parseFloat(getComputedStyle($('.mac-shell')).transitionDuration) < .001, 'reduced motion')
        }
        await setSidebar(closed)
      }
      await checkMidpoint(true)
      check(collapsed() && toggle.getAttribute('aria-expanded') === 'false', 'sidebar collapses to zero')
      await checkMidpoint(false)
      check(!collapsed(), 'sidebar accessible after opening')
      check(brandFits(), 'logo larger than both text lines')
      resizeKey('Home')
      await widthAt(184)
      check(brandFits(), 'name fits narrow sidebar')
      resizeKey('End')
      await widthAt(328)
    }
    // Keep preferences across a real WebKit process restart, then reset.
    if (restart) {
      check(document.documentElement.style.fontFamily.includes('Songti') &&
        document.documentElement.style.fontSize === '110%' &&
        document.documentElement.style.getPropertyValue('--ui-zoom') === '1.1', 'display persisted')
    }
    if(restart) {
      const data=await read()
      check(data.assignments[0].title===edited && data.timer.running && Date.now()>data.timer.startedAt,'restart timer + edit')
      await click('.active-timer-return')
      await button('暂停')
      await wait(async()=>!(await read()).timer.running,'pause saved')
      check((await read()).timer.accumulatedSeconds>0,'elapsed')
      await click('.focus-exit-button')
      await nav('设置')
      await click(brandPanel + ' button')
      check(brandIconAbove(), 'brand defaults restored')
      await click('.display-sample button')
      check(document.documentElement.style.fontSize === '100%' &&
        !document.documentElement.style.fontFamily &&
        document.documentElement.style.getPropertyValue('--ui-zoom') === '0.9', 'reset display')
    } else {
      await nav('设置')
      const planName = sidebarBrand().querySelector('small').textContent
      chooseBrand('图标位置', 'stacked')
      chooseBrand('文字顺序', 'plan')
      await wait(() => sidebarBrand().dataset.layout === 'stacked' &&
        sidebarBrand().querySelector('.brand-copy').firstElementChild.tagName === 'SMALL', 'live brand layout')
      const preview = $('.sidebar-brand-preview .brand-xujin')
      check(preview.dataset.layout === 'stacked' && preview.querySelector('small').textContent === planName, 'matching live preview')
      const mark = sidebarBrand().querySelector('.brand-mark-xujin')
      const markBefore = mark.getBoundingClientRect().width
      const titleBefore = parseFloat(getComputedStyle(sidebarBrand().querySelector('strong')).fontSize)
      const chooseSize = (part, value) => {
        const field = $(`${brandPanel} select[aria-label="${part}大小"]`)
        field.value = value
        field.dispatchEvent(new Event('change', {bubbles:true}))
      }
      chooseSize('图标', 'large')
      chooseSize('应用名称', 'small')
      chooseSize('计划名称', 'large')
      await wait(() => mark.getBoundingClientRect().width > markBefore &&
        parseFloat(getComputedStyle(sidebarBrand().querySelector('strong')).fontSize) < titleBefore &&
        sidebarBrand().querySelector('small').dataset.size === 'large', 'independent brand sizes')
      await click(brandPanel + ' input[type="checkbox"]')
      check(!sidebarBrand().querySelector('img') && !$('.sidebar-brand-preview img'), 'brand visibility')
      await click(brandPanel + ' button')
      check(brandIconAbove() && sidebarBrand().querySelector('img') &&
        sidebarBrand().querySelector('.brand-copy').firstElementChild.tagName === 'STRONG', 'brand defaults')
      chooseBrand('图标位置', 'right')
      await wait(() => sidebarBrand().querySelector('.brand-mark').getBoundingClientRect().left >=
        sidebarBrand().querySelector('.brand-copy').getBoundingClientRect().right, 'right-side icon')
      const displayField = label => [...document.querySelectorAll('.display-settings label')]
        .find(el => el.querySelector('span').textContent === label).querySelector('select')
      const select = (label, value) => {
        const element = displayField(label)
        element.value = value
        element.dispatchEvent(new Event('change', {bubbles:true}))
      }
      await click('.display-sample button')
      const sampleSize = () => parseFloat(getComputedStyle($('.display-sample span')).fontSize)
      const beforeSize = sampleSize()
      select('字体', 'song')
      select('文字大小', '130')
      resizeKey('Home')
      await widthAt(184)
      check(brandFits(), 'name and logo fit narrow sidebar with large text')
      resizeKey('End')
      await widthAt(328)
      select('文字大小', '110')
      check(sampleSize() > beforeSize && getComputedStyle(displayField('字体')).fontFamily.includes('Songti'), 'font and type size')
      for (const scale of ['125', '80', '110']) {
        select('界面缩放', scale)
        await pause(300)
        check(Math.abs($('.sidebar').getBoundingClientRect().height - innerHeight) < 2, 'viewport '+scale)
        if (!chromeAligned()) throw Error('native controls drift at '+scale+'%')
      }
      await nav('任务')
      const taskBar = await wait(() => $('.task-hub-toolbar'), 'task toolbar')
      const summary = await wait(() => $('.task-inbox-summary'), 'task summary')
      await pause(320)
      const topbar = $('.main-area > .topbar')
      check(taskBar.getBoundingClientRect().top >= topbar.getBoundingClientRect().bottom &&
        taskBar.getBoundingClientRect().bottom <= summary.getBoundingClientRect().top, 'task toolbar does not overlap summary')
      await button('任务组')
      check(Boolean($('.task-hub-toolbar .toggle-label')), 'group toolbar')
      await nav('设置')
      await pause(320)
      const toolbar = $('.main-area > .topbar')
      const scroller = $('.mac-page-scroll')
      const scroll = top => scroller.scrollTo({ top, behavior: 'instant' })
      scroll(420)
      await wait(() => scroller.scrollTop >= 200, 'settings scrolled')
      check(window.scrollY === 0 && !scroller.contains(toolbar) && !scroller.contains(sidebar) &&
        parseFloat(getComputedStyle($('.page-heading')).opacity) === 1 &&
        getComputedStyle($('.mac-toolbar-glass')).pointerEvents === 'none', 'chrome outside main scroll')
      check(getComputedStyle(scroller).overscrollBehaviorY === 'contain' &&
        getComputedStyle(document.scrollingElement).overscrollBehaviorY === 'none' &&
        getComputedStyle($('.sidebar > nav')).overscrollBehaviorY === 'none', 'elasticity only in main scroll')
      const still = () => Math.abs(toolbar.getBoundingClientRect().top) < 1 &&
        Math.abs(sidebar.getBoundingClientRect().top) < 1
      scroll(0)
      await wait(() => scroller.scrollTop === 0, 'top edge')
      check(still(), 'chrome aligned at top edge')
      scroll(100000)
      await wait(() => scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 2, 'bottom edge')
      check(scroller.scrollTop > 0 && still() && window.scrollY === 0, 'chrome aligned at bottom edge')
      const shortScroller = document.createElement('div')
      shortScroller.className = 'mac-page-scroll'
      const shortContent = shortScroller.appendChild(document.createElement('div'))
      shortContent.className = 'page-content'
      shortContent.textContent = '短页面'
      scroller.parentElement.appendChild(shortScroller)
      try {
        for (const zoom of ['80', '125']) {
          select('界面缩放', zoom)
          await pause(100)
          const range = shortScroller.scrollHeight - shortScroller.clientHeight
          shortScroller.scrollTo({ top: 100, behavior: 'instant' })
          check(range > 0 && range <= 3 && shortScroller.scrollTop > 0 && still() &&
            window.scrollY === 0, 'short page has isolated edge range at '+zoom+'%')
        }
      } finally {
        shortScroller.remove()
        select('界面缩放', '110')
      }
      const action = $('.topbar-actions [aria-label*="计划"]')
      const rect = action.getBoundingClientRect()
      check(action.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)), 'toolbar actions still clickable')
      await setSidebar(true)
      check(Math.abs(toolbar.getBoundingClientRect().top) < 1 && Math.abs(toolbar.getBoundingClientRect().left) < 1, 'fixed toolbar with sidebar hidden')
      await setSidebar(false)
      await nav('月历')
      await wait(() => $('.calendar-cell'), 'calendar after scroll')
      await wait(() => scroller.scrollTop === 0 && window.scrollY === 0, 'navigation resets content scroll')
      await nav('设置')
      const input=await wait(()=>$('input[accept="application/json"]'),'file')
      const upload = plan => {
        const files=new DataTransfer()
        files.items.add(new File([JSON.stringify(plan)],'fixture.json',{type:'application/json'}))
        input.files=files.files
        input.dispatchEvent(new Event('change',{bubbles:true}))
      }
      const prior=await read()
      upload({...next,schemaVersion:999})
      await wait(()=>report.some(s=>s.includes('不支持该备份版本')),'reject future schema')
      check((await read())?.dataRevision===prior?.dataRevision,'invalid input unchanged')
      upload(next)
      await wait(() => getComputedStyle(scroller).overflowY === 'hidden', 'dialog locks content scroll')
      await button('确认覆盖')
      const data=await wait(async()=>{const d=await read();return d?.assignments[0]?.title==='合成练习'&&d},'save')
      await wait(() => getComputedStyle(scroller).overflowY === 'auto', 'dialog releases content scroll')
      check(data.planVersions[0].id===next.planVersions[0].id && data.conflictBackups.length===1,'JSON + history')
      upload(next)
      await button('确认覆盖')
      await wait(async()=>(await read()).dataRevision>data.dataRevision,'repeat')
      check((await read()).assignments.length===1,'repeat no duplicates')
      upload({...next,assignments:[{...next.assignments[0],title:'临时内容'}]})
      await button('确认覆盖')
      await wait(async()=>(await read()).assignments[0].title==='临时内容','replace')
      await button('恢复上一步')
      await wait(async()=>(await read()).assignments[0].title==='合成练习','rollback')
      await button('查看恢复差异')
      await wait(()=>document.body.innerText.includes('恢复计划版本前预览'),'version diff')
      await click('[role=dialog] .icon-button')
      await button('导出 JSON')
      await wait(()=>window.saved.includes('json'),'json output')
      await nav('导出')
      for (const [name,ext] of [['统计 CSV','csv'],['下载 ICS','ics'],['HTML','html'],['月历 PNG','png']]) {
        await button(name)
        await wait(()=>window.saved.includes(ext),name)
      }
      await button('月历 PDF')
      await wait(()=>window.printRequests===1,'print IPC')
      check($('#desktop-report').shadowRoot.textContent.includes('合成练习'),'JSON CSV ICS HTML PNG + print DOM/IPC')
      await nav('月历')
      await wait(()=>$('.calendar-cell'),'月历')
      await button('周')
      check(document.querySelectorAll('.calendar-week-day').length===7,'month/week')
      await nav('目标')
      await wait(()=>document.body.innerText.includes('合成目标'),'目标')
      await nav('统计')
      await click('.stats-overview-more summary')
      await wait(()=>document.body.innerText.includes('学习热力图'),'heatmap')
      await nav('今日')
      await button('添加任务')
      await click('.add-task-mode-card')
      await click('.add-task-kind-card')
      const draft=await wait(()=>$('[placeholder="例如：今晚看完第三章"]'),'input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(draft,'新录入练习')
      draft.dispatchEvent(new Event('input',{bubbles:true}))
      await button('保存到录入')
      await wait(async()=>JSON.stringify((await read()).intakeBatches).includes('新录入练习'),'intake')
      await nav('今日')
      await click('.task-settings-action')
      const field=await wait(()=>$('#today-task-form input[name=title]'),'edit')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,edited)
      field.dispatchEvent(new Event('input',{bubbles:true}))
      await button('保存修改')
      await wait(async()=>(await read()).assignments[0].title===edited,'edited')
      document.title='WK-STEP:worker'
      const answer=await new Promise((resolve,reject)=>{
        const w=new Worker('/assets/'+worker,{type:'module'})
        w.onmessage=e=>{w.terminate();resolve(e.data)}
        w.onerror=e=>reject(Error('worker: '+e.message))
        w.postMessage({preparedState:data,baseline:data,event})
      })
      check(answer.ok && Array.isArray(answer.proposals),'worker')
      await setSidebar(true)
      check(collapsed(), 'collapse before timer')
      await button('开始计时')
      await wait(async()=>(await read()).timer.running,'timer started')
      await pause(1150)
    }
    finish('PASS')
  } catch(e) {
    finish('FAIL', String(e), String(window.saved), document.body.innerText.slice(-210))
  }
}
