import template from './content.html';
import sidebarSettingsTemplate from './sidebar-settings.html';

class ContentFieldController {
  constructor($scope) {
    'ngInject';

    this.$scope = $scope;
    $scope.$on('onBindFieldSettings_Content', (e, args) => {
      this.field.CustomSettings = sidebarSettingsTemplate;
    });

  }

  $onInit() {
    // this.$scope.$on(('onUpdatedField_' + this.field.Id), (e, args) => {
    //   const panes = this.field.Settings.Content?.match(/data-pane="(\w+)"/gim);
    //   for (const pane of panes) {
    //     const element = document.querySelector('#contentFieldPanes_' + this.field.Id);
    //     element.insertAdjacentHTML('beforeend', `<div data-pane="${pane}" data-pane-title="${pane}"></div>`);
    //   }
    // });
  }
}

const ContentFieldComponent = {
  bindings: {
    field: '<',
  },
  controller: ContentFieldController,
  controllerAs: '$',
  templateUrl: template,
};

export default ContentFieldComponent;
