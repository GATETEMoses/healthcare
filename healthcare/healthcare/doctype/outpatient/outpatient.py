import frappe
from frappe import _
from frappe.utils import get_datetime

from frappe.model.document import Document


class Outpatient(Document):
    def validate(self):
        for row in self.consumables:
            if not row.quantity or row.quantity <= 0:
                frappe.throw(_("Consumables row {0} requires a positive quantity.").format(row.idx))
        if self.status == "Discharged" and not self.discharge_time:
            frappe.throw(_("Enter the discharge date and time."))
        if self.discharge_time and get_datetime(self.discharge_time) < get_datetime(self.visit_time):
            frappe.throw(_("Discharge cannot precede the visit."))
        if self.discharge_time and self.status != "Discharged":
            frappe.throw(_("Set the status to Discharged or clear the discharge time."))
