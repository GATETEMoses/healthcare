// Copyright (c) 2016, ESS LLP and contributors
// For license information, please see license.txt
{% include 'healthcare/regional/india/abdm/js/patient.js' %}

frappe.ui.form.on('Patient', {
	refresh: function (frm) {
		frm.set_query('patient', 'patient_relation', function () {
			return {
				filters: [
					['Patient', 'name', '!=', frm.doc.name]
				]
			};
		});
		frm.set_query('customer_group', {'is_group': 0});
		frm.set_query('default_price_list', { 'selling': 1});

		if (frappe.defaults.get_default('patient_name_by') != 'Naming Series') {
			frm.toggle_display('naming_series', false);
		} else {
			erpnext.toggle_naming_series();
		}

		if (frappe.defaults.get_default('collect_registration_fee') && frm.doc.status == 'Disabled') {
			frm.add_custom_button(__('Invoice Patient Registration'), function () {
				invoice_registration(frm);
			});
		}

		if (frm.doc.patient_name && frappe.user.has_role('Physician')) {
			frm.add_custom_button(__('Patient Progress'), function() {
				frappe.route_options = {'patient': frm.doc.name};
				frappe.set_route('patient-progress');
			}, __('View'));

			frm.add_custom_button(__('Patient History'), function() {
				frappe.route_options = {'patient': frm.doc.name};
				frappe.set_route('patient_history');
			}, __('View'));
		}

		frappe.dynamic_link = {doc: frm.doc, fieldname: 'name', doctype: 'Patient'};
		frm.toggle_display(['address_html', 'contact_html'], !frm.is_new());

		if (!frm.is_new()) {
			if ((frappe.user.has_role('Nursing User') || frappe.user.has_role('Physician'))) {
				frm.add_custom_button(__('Medical Record'), function () {
					create_medical_record(frm);
				}, __('Create'));
				frm.toggle_enable(['customer'], 0);
			}
			frappe.contacts.render_address_and_contact(frm);
			erpnext.utils.set_party_dashboard_indicators(frm);
		} else {
			frappe.contacts.clear_address_and_contact(frm);
		}
	},

	onload: function (frm) {
		if (frm.doc.dob) {
			$(frm.fields_dict['age_html'].wrapper).html(`${__('AGE')} : ${get_age(frm.doc.dob)}`);
		} else {
			$(frm.fields_dict['age_html'].wrapper).html('');
		}
	}
});

frappe.ui.form.on('Patient', 'dob', function(frm) {
	if (frm.doc.dob) {
		let today = new Date();
		let birthDate = new Date(frm.doc.dob);
		if (today < birthDate) {
			frappe.msgprint(__('Please select a valid Date'));
			frappe.model.set_value(frm.doctype,frm.docname, 'dob', '');
		} else {
			let age_str = get_age(frm.doc.dob);
			$(frm.fields_dict['age_html'].wrapper).html(`${__('AGE')} : ${age_str}`);
		}
	} else {
		$(frm.fields_dict['age_html'].wrapper).html('');
	}
});

frappe.ui.form.on('Patient Relation', {
	patient_relation_add: function(frm){
		frm.fields_dict['patient_relation'].grid.get_field('patient').get_query = function(doc){
			let patient_list = [];
			if(!doc.__islocal) patient_list.push(doc.name);
			$.each(doc.patient_relation, function(idx, val){
				if (val.patient) patient_list.push(val.patient);
			});
			return { filters: [['Patient', 'name', 'not in', patient_list]] };
		};
	}
});

let create_medical_record = function (frm) {
	frappe.route_options = {
		'patient': frm.doc.name,
		'status': 'Open',
		'reference_doctype': 'Patient Medical Record',
		'reference_owner': frm.doc.owner
	};
	frappe.new_doc('Patient Medical Record');
};

let get_age = function (birth) {
	let birth_moment = moment(birth);
	let current_moment = moment(Date());
	let diff = moment.duration(current_moment.diff(birth_moment));
	return `${diff.years()} ${__('Year(s)')} ${diff.months()} ${__('Month(s)')} ${diff.days()} ${__('Day(s)')}`
};

let create_vital_signs = function (frm) {
	if (!frm.doc.name) {
		frappe.throw(__('Please save the patient first'));
	}
	frappe.route_options = {
		'patient': frm.doc.name,
	};
	frappe.new_doc('Vital Signs');
};

let create_encounter = function (frm) {
	if (!frm.doc.name) {
		frappe.throw(__('Please save the patient first'));
	}
	frappe.route_options = {
		'patient': frm.doc.name,
	};
	frappe.new_doc('Patient Encounter');
};

let invoice_registration = function (frm) {
	frappe.call({
		doc: frm.doc,
		method: 'invoice_patient_registration',
		callback: function(data) {
			if (!data.exc) {
				if (data.message) {
					var doc = frappe.model.sync(data.message);
					frappe.set_route("Form", doc[0].doctype, doc[0].name);
				}
			}
		}
	});
};

// Rwanda 3.0.4 (npm), see public/rwanda.LICENSE.
const residenceFields = ['province', 'district', 'sector', 'cell', 'village'];
let residenceData;

async function updateResidence(frm) {
	if (!residenceData) {
		residenceData = fetch('/assets/healthcare/rwanda.json')
			.then(response => response.json())
			.catch(() => {
				residenceData = null;
				frappe.msgprint(__('Could not load residence options. Please reload the form.'));
			});
	}
	let locations = await residenceData;
	if (!locations) return;
	for (const key of residenceFields) {
		const choices = Array.isArray(locations) ? locations : Object.keys(locations || {});
		frm.set_df_property(key, 'options', ['', ...choices].join('\n'));
		frm.toggle_enable(key, choices.length > 0);
		locations = locations?.[frm.doc[key]];
	}
}

function updateIdentification(frm) {
	frm.toggle_enable('uid', !!frm.doc.go_manual);
	frm.set_df_property('patient_id_set', 'description', frm.doc.uid ? __('Identification recorded') : '');
}

frappe.ui.form.on('Patient', {
	before_load(frm) {
		// Keep saved selections available until the location data arrives.
		for (const key of residenceFields) {
			frm.fields_dict[key].df.options = ['', frm.doc[key] || ''].join('\n');
		}
	},
	refresh(frm) {
		updateIdentification(frm);
		frm.toggle_display('dob', !!frm.doc.manual_dob || !!frm.doc.dob);
		return updateResidence(frm);
	},
	go_manual: updateIdentification,
	uid(frm) {
		return frm.set_value('patient_id_set', frm.doc.uid ? 1 : 0);
	},
	manual_dob(frm) {
		if (frm.doc.dob && !frm.doc.manual_dob) {
			frappe.msgprint(__('Clear the date of birth before entering an estimated year.'));
			return frm.set_value('manual_dob', 1);
		}
		frm.toggle_display('dob', !!frm.doc.manual_dob);
		if (frm.doc.manual_dob) return frm.set_value('estimated_birth_year', null);
	},
});

residenceFields.slice(0, -1).forEach((field, index) => {
	frappe.ui.form.on('Patient', field, async function (frm) {
		for (const child of residenceFields.slice(index + 1)) {
			if (frm.doc[child]) await frm.set_value(child, '');
		}
		await updateResidence(frm);
	});
});
