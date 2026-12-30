import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogueApi } from '@/api/catalogue.api';
import { salonApi } from '@/api/salon.api';
import type {
  BranchOffering,
  BranchOfferingRequest,
  CreateSalonServiceRequest,
  ServiceCategoryRequest,
  UpdateSalonServiceRequest,
  UpdateServiceCategoryRequest,
} from '@/api/types';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField, TextAreaField } from '@/components/ui/Form';
import ImageUploadField from '@/components/ui/ImageUploadField';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useActiveSalon } from './ActiveSalon';
import { useBookingClash } from './useBookingClash';

type CategoryDraft = { name: string; description: string; active: boolean };
type ServiceDraft = {
  category: string; name: string; description: string; durationMinutes: string; price: string;
  bufferBeforeMinutes: string; bufferAfterMinutes: string;
};
type OfferingDraft = { serviceId: string; price: string; durationMinutes: string };
type CategorySave =
  | { kind: 'create'; body: ServiceCategoryRequest }
  | { kind: 'update'; id: string; body: UpdateServiceCategoryRequest };
type ServiceSave =
  | { kind: 'create'; body: CreateSalonServiceRequest }
  | { kind: 'update'; id: string; body: UpdateSalonServiceRequest };

const emptyCategory: CategoryDraft = { name: '', description: '', active: true };
const emptyService: ServiceDraft = {
  category: '', name: '', description: '', durationMinutes: '30', price: '', bufferBeforeMinutes: '0', bufferAfterMinutes: '0',
};
const MAX_GAP_MINUTES = 240;
const isGap = (minutes: number): boolean => Number.isInteger(minutes) && minutes >= 0 && minutes <= MAX_GAP_MINUTES;
const emptyOffering: OfferingDraft = { serviceId: '', price: '', durationMinutes: '' };

export default function ServicesPage() {
  useDocumentTitle('Services');
  const { membership, salon } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const { guard, clashDialog } = useBookingClash(salonId);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategory);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [serviceDraft, setServiceDraft] = useState<ServiceDraft>(emptyService);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [offeringDraft, setOfferingDraft] = useState<OfferingDraft>(emptyOffering);
  const [activeImageServiceId, setActiveImageServiceId] = useState<string | null>(null);
  const [imageErrorByService, setImageErrorByService] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ['branches', salonId],
    queryFn: () => salonApi.listBranches(salonId),
  });
  const categoriesQuery = useQuery({
    queryKey: ['service-categories', salonId, includeInactive],
    queryFn: () => catalogueApi.listCategories(salonId, includeInactive),
  });
  const servicesQuery = useQuery({
    queryKey: ['services', salonId, includeInactive],
    queryFn: () => catalogueApi.listServices(salonId, includeInactive),
  });
  const branches = branchesQuery.data ?? [];
  const activeBranches = branches.filter((branch) => branch.status === 'ACTIVE');
  const branchId = activeBranches.some((branch) => branch.id === selectedBranchId)
    ? selectedBranchId
    : activeBranches[0]?.id ?? '';
  const offeringsQuery = useQuery({
    queryKey: ['branch-offerings', salonId, branchId],
    queryFn: () => catalogueApi.listBranchOfferings(salonId, branchId),
    enabled: !!branchId,
  });
  const categories = categoriesQuery.data ?? [];
  const services = servicesQuery.data ?? [];
  const offerings = offeringsQuery.data ?? [];
  const activeServices = services.filter((service) => service.status === 'ACTIVE');
  const offeredServices = offerings.filter((offering) => offering.offered);

  const refreshCatalogue = async () => {
    setError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['service-categories', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['services', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId] }),
    ]);
  };
  const reportError = (reason: unknown) => setError(userMessage(reason, 'We could not save this catalogue change.'));

  const categorySave = useMutation({
    mutationFn: (command: CategorySave) => command.kind === 'update'
      ? catalogueApi.updateCategory(salonId, command.id, command.body)
      : catalogueApi.createCategory(salonId, command.body),
    onSuccess: async () => {
      setCategoryDraft(emptyCategory);
      setEditingCategoryId(null);
      setError(null);
      await refreshCatalogue();
    },
    onError: reportError,
  });
  const categoryDeactivate = useMutation({
    mutationFn: (id: string) => catalogueApi.deactivateCategory(salonId, id),
    onSuccess: refreshCatalogue,
    onError: reportError,
  });
  const serviceSave = useMutation({
    mutationFn: (command: ServiceSave) => command.kind === 'update'
      ? catalogueApi.updateService(salonId, command.id, command.body)
      : catalogueApi.createService(salonId, command.body),
    onSuccess: async () => {
      setServiceDraft(emptyService);
      setEditingServiceId(null);
      setError(null);
      await refreshCatalogue();
    },
    onError: reportError,
  });
  const serviceDeactivate = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => guard(`Deactivate ${name}`, (bookingDecisions) =>
      catalogueApi.deactivateService(salonId, id, bookingDecisions)),
    onSuccess: refreshCatalogue,
    onError: reportError,
  });
  const serviceActivate = useMutation({
    mutationFn: (id: string) => catalogueApi.activateService(salonId, id),
    onSuccess: refreshCatalogue,
    onError: reportError,
  });
  const serviceImageUpload = useMutation({
    mutationFn: ({ serviceId, file }: { serviceId: string; file: File }) => {
      setActiveImageServiceId(serviceId);
      return catalogueApi.uploadServiceImage(salonId, serviceId, file);
    },
    onSuccess: async (updated) => {
      setActiveImageServiceId(null);
      setImageErrorByService((prev) => ({ ...prev, [updated.id]: null }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['services', salonId] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
      ]);
    },
    onError: (reason, variables) => {
      setActiveImageServiceId(null);
      setImageErrorByService((prev) => ({
        ...prev,
        [variables.serviceId]: userMessage(reason, 'Could not upload service image.'),
      }));
    },
  });
  const serviceImageRemove = useMutation({
    mutationFn: (serviceId: string) => {
      setActiveImageServiceId(serviceId);
      return catalogueApi.deleteServiceImage(salonId, serviceId);
    },
    onSuccess: async (updated) => {
      setActiveImageServiceId(null);
      setImageErrorByService((prev) => ({ ...prev, [updated.id]: null }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['services', salonId] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
      ]);
    },
    onError: (reason, serviceId) => {
      setActiveImageServiceId(null);
      setImageErrorByService((prev) => ({
        ...prev,
        [serviceId]: userMessage(reason, 'Could not remove service image.'),
      }));
    },
  });
  const offeringSave = useMutation({
    mutationFn: ({ serviceId, body }: { serviceId: string; body: BranchOfferingRequest }) =>
      catalogueApi.saveBranchOffering(salonId, branchId, serviceId, body),
    onSuccess: async () => {
      setOfferingDraft(emptyOffering);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId, branchId] });
    },
    onError: reportError,
  });
  const offeringDeactivate = useMutation({
    mutationFn: (offering: BranchOffering) => guard(`Stop offering ${offering.name} at this branch`, (bookingDecisions) =>
      catalogueApi.deactivateBranchOffering(salonId, branchId, offering.serviceId, {
        offered: false,
        price: offering.priceOverride ?? undefined,
        durationMinutes: offering.durationMinutesOverride ?? undefined,
        bookingDecisions,
      })),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId, branchId] });
    },
    onError: reportError,
  });

  const saveCategory = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const body: ServiceCategoryRequest = {
      name: categoryDraft.name.trim(),
      description: categoryDraft.description.trim() || undefined,
    };
    if (!body.name) {
      setError('Enter a category name.');
      return;
    }
    categorySave.mutate(editingCategoryId
      ? { kind: 'update', id: editingCategoryId, body: { ...body, active: categoryDraft.active } }
      : { kind: 'create', body });
  };

  const saveService = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const durationMinutes = Number(serviceDraft.durationMinutes);
    const price = Number(serviceDraft.price);
    if (!serviceDraft.name.trim() || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 720
      || serviceDraft.price.trim() === '' || !Number.isFinite(price) || price < 0) {
      setError('Enter a service name, a price of 0 or more, and a duration between 5 and 720 minutes.');
      return;
    }
    // Empty is no gap
    const bufferBeforeMinutes = Number(serviceDraft.bufferBeforeMinutes);
    const bufferAfterMinutes = Number(serviceDraft.bufferAfterMinutes);
    if (!isGap(bufferBeforeMinutes) || !isGap(bufferAfterMinutes)) {
      setError(`Enter a time before and after the visit between 0 and ${MAX_GAP_MINUTES} minutes.`);
      return;
    }
    const base = {
      name: serviceDraft.name.trim(),
      description: serviceDraft.description.trim() || undefined,
      category: serviceDraft.category || undefined,
      durationMinutes,
      price,
      // Always sent: the API takes a missing gap as none
      bufferBeforeMinutes,
      bufferAfterMinutes,
    };
    if (editingServiceId) {
      const existingService = services.find((service) => service.id === editingServiceId);
      if (!existingService) {
        setError('This service is no longer available. Reload the page and try again.');
        return;
      }
      serviceSave.mutate({
        kind: 'update',
        id: editingServiceId,
        body: { ...base, version: existingService.version },
      });
      return;
    }
    serviceSave.mutate({ kind: 'create', body: base });
  };

  const saveOffering = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const price = offeringDraft.price === '' ? undefined : Number(offeringDraft.price);
    const durationMinutes = offeringDraft.durationMinutes === '' ? undefined : Number(offeringDraft.durationMinutes);
    if (!offeringDraft.serviceId
      || (price !== undefined && (!Number.isFinite(price) || price < 0))
      || (durationMinutes !== undefined && (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 720))) {
      setError('Choose a service and enter a valid optional price or duration override.');
      return;
    }
    offeringSave.mutate({
      serviceId: offeringDraft.serviceId,
      body: {
        offered: true,
        ...(price !== undefined ? { price } : {}),
        ...(durationMinutes !== undefined ? { durationMinutes } : {}),
      },
    });
  };

  const loading = branchesQuery.isLoading || categoriesQuery.isLoading || servicesQuery.isLoading;
  const queryError = branchesQuery.isError || categoriesQuery.isError || servicesQuery.isError || offeringsQuery.isError;

  return (
    <div className="max-w-4xl space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Services</h1>
          <p className="mt-2 text-ash">Manage your service menu and branch prices.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="includeInactive" checked={includeInactive} onChange={(event) => setIncludeInactive(event.target.checked)} />
          Show inactive
        </label>
      </header>

      {error && <Notice>{error}</Notice>}
      {queryError && <Notice>We could not load catalogue data. Please try again.</Notice>}
      {loading && <Spinner label="Loading your service catalogue" />}

      {!loading && (
        <>
          <section className="space-y-5">
            <h2 id="categories-heading" className="font-display text-2xl">Categories</h2>
            <form aria-labelledby="categories-heading" onSubmit={saveCategory} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
              <TextField label="Category name" name="name" maxLength={100} required value={categoryDraft.name} onChange={(event) => setCategoryDraft({ ...categoryDraft, name: event.target.value })} />
              <TextField label="Description (optional)" name="description" maxLength={1000} value={categoryDraft.description} onChange={(event) => setCategoryDraft({ ...categoryDraft, description: event.target.value })} />
              {editingCategoryId && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="active" checked={categoryDraft.active} onChange={(event) => setCategoryDraft({ ...categoryDraft, active: event.target.checked })} />
                  Active
                </label>
              )}
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={categorySave.isPending}>{categorySave.isPending ? 'Saving…' : editingCategoryId ? 'Save category' : 'Add category'}</Button>
                {editingCategoryId && <Button type="button" variant="outline" onClick={() => { setEditingCategoryId(null); setCategoryDraft(emptyCategory); }}>Cancel</Button>}
              </div>
            </form>
            <ul className="divide-y divide-line bg-paper">
              {categories.map((category) => (
                <li key={category.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{category.name} {!category.active && <span className="text-xs text-ash">(inactive)</span>}</p>
                    {category.description && <p className="mt-1 text-sm text-ash">{category.description}</p>}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setCategoryDraft({ name: category.name, description: category.description ?? '', active: category.active }); setEditingCategoryId(category.id); }}>Edit</Button>
                    {category.active && <Button variant="outline" disabled={categoryDeactivate.isPending} onClick={() => categoryDeactivate.mutate(category.id)}>Deactivate</Button>}
                  </div>
                </li>
              ))}
              {categories.length === 0 && <li className="p-4 text-sm text-ash">No categories found.</li>}
            </ul>
          </section>

          <section className="space-y-5">
            <h2 id="service-menu-heading" className="font-display text-2xl">Service menu</h2>
            <form aria-labelledby="service-menu-heading" onSubmit={saveService} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
              <TextField label="Service name" name="name" maxLength={120} required value={serviceDraft.name} onChange={(event) => setServiceDraft({ ...serviceDraft, name: event.target.value })} />
              <SelectField label="Category" name="category" value={serviceDraft.category} onChange={(event) => setServiceDraft({ ...serviceDraft, category: event.target.value })}>
                <option value="">Uncategorised</option>
                {categories.filter((category) => category.active).map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}
              </SelectField>
              <TextAreaField label="Description (optional)" name="description" maxLength={2000} value={serviceDraft.description} onChange={(event) => setServiceDraft({ ...serviceDraft, description: event.target.value })} />
              <TextField label="Default duration (minutes)" name="durationMinutes" type="number" min={5} max={720} required value={serviceDraft.durationMinutes} onChange={(event) => setServiceDraft({ ...serviceDraft, durationMinutes: event.target.value })} />
              <TextField label={`Default price (${salon?.defaultCurrency ?? ''})`} name="price" type="number" min={0} step="0.01" required value={serviceDraft.price} onChange={(event) => setServiceDraft({ ...serviceDraft, price: event.target.value })} />
              <TextField label="Time before the visit (minutes)" hint="To prepare. The team member can't be booked in this time." name="bufferBeforeMinutes" type="number" min={0} max={MAX_GAP_MINUTES} value={serviceDraft.bufferBeforeMinutes} onChange={(event) => setServiceDraft({ ...serviceDraft, bufferBeforeMinutes: event.target.value })} />
              <TextField label="Time after the visit (minutes)" hint="To clean up. Changes only count for new bookings." name="bufferAfterMinutes" type="number" min={0} max={MAX_GAP_MINUTES} value={serviceDraft.bufferAfterMinutes} onChange={(event) => setServiceDraft({ ...serviceDraft, bufferAfterMinutes: event.target.value })} />
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={serviceSave.isPending}>{serviceSave.isPending ? 'Saving…' : editingServiceId ? 'Save service' : 'Add service'}</Button>
                {editingServiceId && <Button type="button" variant="outline" onClick={() => { setEditingServiceId(null); setServiceDraft(emptyService); }}>Cancel</Button>}
              </div>
            </form>
            <ul className="divide-y divide-line bg-paper">
              {services.map((service) => (
                <li key={service.id} className="space-y-4 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-medium">{service.name} {service.status === 'INACTIVE' && <span className="text-xs text-ash">(inactive)</span>}</p>
                      <p className="mt-1 text-sm text-ash">
                        {service.category ?? 'Uncategorised'}
                        {' · '}{service.durationMinutes} min · {service.price} {service.currency}
                        {service.bufferBeforeMinutes > 0 && ` · ${service.bufferBeforeMinutes} min before`}
                        {service.bufferAfterMinutes > 0 && ` · ${service.bufferAfterMinutes} min after`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => {
                        setServiceDraft({
                          category: service.category ?? '',
                          name: service.name,
                          description: service.description ?? '',
                          durationMinutes: String(service.durationMinutes),
                          price: String(service.price),
                          bufferBeforeMinutes: String(service.bufferBeforeMinutes),
                          bufferAfterMinutes: String(service.bufferAfterMinutes),
                        });
                        setEditingServiceId(service.id);
                      }}>Edit</Button>
                      {service.status === 'ACTIVE'
                        ? <Button variant="outline" disabled={serviceDeactivate.isPending} onClick={() => { setError(null); serviceDeactivate.mutate(service); }}>Deactivate</Button>
                        : <Button variant="outline" disabled={serviceActivate.isPending} onClick={() => serviceActivate.mutate(service.id)}>Activate</Button>}
                    </div>
                  </div>
                  <ImageUploadField
                    title={`${service.name} image`}
                    description="Shown on this service card on your public salon details page."
                    imageUrl={service.imageUrl}
                    fallbackLabel={service.name}
                    previewClassName="aspect-[1.7] w-32"
                    uploading={serviceImageUpload.isPending && activeImageServiceId === service.id}
                    removing={serviceImageRemove.isPending && activeImageServiceId === service.id}
                    error={imageErrorByService[service.id]}
                    onUpload={(file) => serviceImageUpload.mutate({ serviceId: service.id, file })}
                    onRemove={() => serviceImageRemove.mutate(service.id)}
                  />
                </li>
              ))}
              {services.length === 0 && <li className="p-4 text-sm text-ash">No services found.</li>}
            </ul>
          </section>

          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="branch-pricing-heading" className="font-display text-2xl">Branch pricing</h2>
                <p className="mt-1 text-sm text-ash">Prices must use {salon?.defaultCurrency ?? 'the salon default currency'}.</p>
              </div>
              <SelectField label="Branch" name="branchId" value={branchId} onChange={(event) => setSelectedBranchId(event.target.value)} disabled={activeBranches.length === 0}>
                {activeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </SelectField>
            </div>
            {activeBranches.length === 0 ? (
              <Notice tone="info">Add an active branch before setting branch prices.</Notice>
            ) : (
              <>
                {activeServices.length === 0 ? (
                  <Notice tone="info">Add an active service before setting branch prices.</Notice>
                ) : (
                <form aria-labelledby="branch-pricing-heading" onSubmit={saveOffering} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
                  <SelectField label="Service" name="serviceId" required value={offeringDraft.serviceId} onChange={(event) => setOfferingDraft({ ...offeringDraft, serviceId: event.target.value, price: '', durationMinutes: '' })}>
                    <option value="">Choose a service</option>
                    {activeServices.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                  </SelectField>
                  <TextField label={`Price override (${salon?.defaultCurrency ?? ''}, optional)`} name="price" type="number" min={0} step="0.01" value={offeringDraft.price} onChange={(event) => setOfferingDraft({ ...offeringDraft, price: event.target.value })} />
                  <TextField label="Duration override (minutes, optional)" name="durationMinutes" type="number" min={5} max={720} value={offeringDraft.durationMinutes} onChange={(event) => setOfferingDraft({ ...offeringDraft, durationMinutes: event.target.value })} />
                  <p className="text-sm text-ash sm:col-span-2">Leave overrides blank to use the service defaults.</p>
                  <div className="flex items-center"><Button type="submit" disabled={!branchId || offeringSave.isPending}>{offeringSave.isPending ? 'Saving…' : 'Save branch offering'}</Button></div>
                </form>
                )}
                {offeringsQuery.isLoading ? <Spinner label="Loading branch prices" /> : (
                  <ul className="divide-y divide-line bg-paper">
                    {offeredServices.map((offering) => {
                      return (
                        <li key={offering.serviceId} className="flex flex-wrap items-center justify-between gap-4 p-4">
                          <div>
                            <p className="font-medium">{offering.name} {offering.serviceStatus === 'INACTIVE' && <span className="text-xs text-ash">(inactive service)</span>}</p>
                            <p className="mt-1 text-sm text-ash">
                              {offering.price} {offering.currency} · {offering.durationMinutes} min
                              {offering.priceOverride !== null && ' · Branch price'}
                              {offering.durationMinutesOverride !== null && ' · Branch duration'}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            {offering.serviceStatus === 'ACTIVE' && (
                              <Button variant="outline" onClick={() => setOfferingDraft({
                                serviceId: offering.serviceId,
                                price: offering.priceOverride === null ? '' : String(offering.priceOverride),
                                durationMinutes: offering.durationMinutesOverride === null ? '' : String(offering.durationMinutesOverride),
                              })}>Edit</Button>
                            )}
                            <Button variant="outline" disabled={offeringDeactivate.isPending} onClick={() => offeringDeactivate.mutate(offering)}>Stop offering</Button>
                          </div>
                        </li>
                      );
                    })}
                    {offeredServices.length === 0 && <li className="p-4 text-sm text-ash">No services offered at this branch yet.</li>}
                  </ul>
                )}
              </>
            )}
          </section>
        </>
      )}

      {clashDialog}
    </div>
  );
}
