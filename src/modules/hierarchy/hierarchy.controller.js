const service = require('./hierarchy.service');

async function organogram(req, res) {
  try {
    const data = await service.getHierarchyData();
    res.render('hierarchy/index', {
      activePage: 'hierarchy',
      breadcrumbs: [{ label: 'Hierarquia' }],
      ...data
    });
  } catch (error) {
    console.error('Hierarchy error:', error);
    res.redirect('/dashboard');
  }
}

module.exports = { organogram };
