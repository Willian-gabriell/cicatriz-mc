const service = require('./hierarchy.service');

async function organogram(req, res) {
  try {
    const data = await service.getHierarchyData();
    res.render('hierarchy/index', {
      title: 'Hierarquia',
      ...data,
      member: req.member
    });
  } catch (error) {
    console.error('Hierarchy error:', error);
    req.flash('error', 'Erro ao carregar hierarquia');
    res.redirect('/dashboard');
  }
}

module.exports = { organogram };
